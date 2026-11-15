import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildProblemResponse,
  parseJsonWithSchema,
} from "@/app/lib/platform/problem";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  ALL_WORKSPACE_WEBHOOK_EVENTS,
  createWorkspaceWebhookEndpoint,
  deleteWorkspaceWebhookEndpoint,
  dispatchWorkspaceWebhookEvent,
  isPrivateWebhookNetAllowed,
  listWebhookDeliveries,
  listWorkspaceWebhookEndpoints,
  toggleWorkspaceWebhookEndpoint,
  WorkspaceWebhookEventTypeSchema,
} from "@/app/lib/stateflow/outboundWebhooks";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";

const INSTANCE = "/api/stateflow/webhooks/outbound";

const CreateWebhookActionSchema = z.object({
  action: z.literal("CREATE").optional(),
  workspaceId: z.string().trim().min(1).max(120).optional(),
  label: z.string().trim().min(2).max(80),
  url: z.string().trim().min(4).max(400),
  subscribedEvents: z
    .array(WorkspaceWebhookEventTypeSchema)
    .min(1)
    .max(10)
    .default(["workflow.saved", "review.decided", "billing.fulfilled"]),
  secret: z.string().trim().min(12).max(160).optional(),
});

const ToggleWebhookActionSchema = z.object({
  action: z.literal("TOGGLE"),
  workspaceId: z.string().trim().min(1).max(120).optional(),
  webhookId: z.string().trim().min(1).max(80),
  enabled: z.boolean(),
});

const TestPingActionSchema = z.object({
  action: z.literal("TEST_PING"),
  workspaceId: z.string().trim().min(1).max(120).optional(),
  webhookId: z.string().trim().min(1).max(80),
  eventType: WorkspaceWebhookEventTypeSchema.default("workflow.saved"),
});

const OutboundWebhookPostSchema = z.union([
  ToggleWebhookActionSchema,
  TestPingActionSchema,
  CreateWebhookActionSchema,
]);

export async function GET(request: NextRequest) {
  return runWithStrictDbGuard(INSTANCE, async () => {
    const requestedWs = request.nextUrl.searchParams.get("workspaceId");
    const authz = await authorizeStateFlowRequest(request, {
      instance: INSTANCE,
      permission: "workflow:read",
      workspaceIdOverride: requestedWs,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const resolvedWsId = requestedWs ?? tenant.workspaceId;
    const workspace = await repo.getWorkspace(resolvedWsId);

    if (!workspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${resolvedWsId}' does not exist.`,
          instance: INSTANCE,
        },
        buildVerifiedStateFlowHeaders(storageMode, meta, resolvedWsId),
      );
    }

    return NextResponse.json(
      {
        workspaceId: workspace.id,
        webhooks: await listWorkspaceWebhookEndpoints(workspace.id),
        deliveries: await listWebhookDeliveries(workspace.id),
        supportedEvents: ALL_WORKSPACE_WEBHOOK_EVENTS,
        ssrfPolicy: {
          allowPrivateNet: isPrivateWebhookNetAllowed(),
          timeoutMs: Number(
            process.env.STATEFLOW_OUTBOUND_WEBHOOK_TIMEOUT_MS ?? 2000,
          ),
        },
      },
      {
        status: 200,
        headers: buildVerifiedStateFlowHeaders(storageMode, meta, workspace.id),
      },
    );
  });
}

export async function POST(request: NextRequest) {
  return runWithStrictDbGuard(INSTANCE, async () => {
    const authz = await authorizeStateFlowRequest(request, {
      instance: INSTANCE,
      permission: "workspace:admin",
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const storageMode = repo.getStorageMode();
    const headers = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      tenant.workspaceId,
    );

    const parsed = await parseJsonWithSchema(
      request,
      OutboundWebhookPostSchema,
      {
        instance: INSTANCE,
        invalidJsonType: "https://stateflow.local/errors/invalid-json",
        invalidPayloadType: "https://stateflow.local/errors/validation-failed",
        invalidPayloadTitle: "Invalid Outbound Webhook Payload",
        headers,
      },
    );
    if (!parsed.ok) return parsed.response;

    const targetWorkspaceId = parsed.data.workspaceId ?? tenant.workspaceId;
    if (targetWorkspaceId !== tenant.workspaceId) {
      const targetAuthz = await authorizeStateFlowRequest(request, {
        instance: INSTANCE,
        permission: "workspace:admin",
        workspaceIdOverride: targetWorkspaceId,
      });
      if (!targetAuthz.ok) return targetAuthz.response;
    }

    const workspace = await repo.getWorkspace(targetWorkspaceId);
    if (!workspace) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-not-found",
          title: "Workspace Not Found",
          status: 404,
          detail: `Workspace '${targetWorkspaceId}' does not exist.`,
          instance: INSTANCE,
        },
        headers,
      );
    }

    if (parsed.data.action === "TOGGLE") {
      const updated = await toggleWorkspaceWebhookEndpoint(
        targetWorkspaceId,
        parsed.data.webhookId,
        parsed.data.enabled,
      );
      if (!updated) {
        return buildProblemResponse(
          {
            type: "https://stateflow.local/errors/webhook-not-found",
            title: "Webhook Subscription Not Found",
            status: 404,
            detail: `Webhook '${parsed.data.webhookId}' does not exist in workspace '${targetWorkspaceId}'.`,
            instance: INSTANCE,
          },
          headers,
        );
      }
      return NextResponse.json(
        { ok: true, webhook: updated },
        {
          status: 200,
          headers: buildVerifiedStateFlowHeaders(
            storageMode,
            meta,
            targetWorkspaceId,
          ),
        },
      );
    }

    if (parsed.data.action === "TEST_PING") {
      const deliveries = await dispatchWorkspaceWebhookEvent({
        workspaceId: targetWorkspaceId,
        eventType: parsed.data.eventType,
        targetWebhookId: parsed.data.webhookId,
        data: {
          ping: true,
          triggeredBy: meta.actorId,
          workspaceId: targetWorkspaceId,
        },
      });
      if (deliveries.length === 0) {
        return buildProblemResponse(
          {
            type: "https://stateflow.local/errors/webhook-not-found",
            title: "Webhook Subscription Not Found",
            status: 404,
            detail: `Webhook '${parsed.data.webhookId}' does not exist in workspace '${targetWorkspaceId}'.`,
            instance: INSTANCE,
          },
          headers,
        );
      }
      return NextResponse.json(
        {
          ok: true,
          deliveries,
        },
        {
          status: 200,
          headers: buildVerifiedStateFlowHeaders(
            storageMode,
            meta,
            targetWorkspaceId,
          ),
        },
      );
    }

    const created = await createWorkspaceWebhookEndpoint({
      workspaceId: targetWorkspaceId,
      label: parsed.data.label,
      url: parsed.data.url,
      subscribedEvents: parsed.data.subscribedEvents,
      secret: parsed.data.secret,
    });
    if (!created.ok) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/webhook-registration-failed",
          title:
            created.status === 422
              ? "Webhook URL Rejected by SSRF Guard"
              : "Webhook Subscription Limit Reached",
          status: created.status,
          detail: created.detail,
          instance: INSTANCE,
        },
        headers,
      );
    }

    return NextResponse.json(
      {
        ok: true,
        webhook: created.webhook,
        signingSecret: created.signingSecret,
      },
      {
        status: 201,
        headers: buildVerifiedStateFlowHeaders(
          storageMode,
          meta,
          targetWorkspaceId,
        ),
      },
    );
  });
}

export async function DELETE(request: NextRequest) {
  return runWithStrictDbGuard(INSTANCE, async () => {
    const requestedWs = request.nextUrl.searchParams.get("workspaceId");
    const webhookId =
      request.nextUrl.searchParams.get("webhookId")?.trim() ?? "";

    const authz = await authorizeStateFlowRequest(request, {
      instance: INSTANCE,
      permission: "workspace:admin",
      workspaceIdOverride: requestedWs,
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    const repo = getStateFlowGovernanceRepository();
    const resolvedWsId = requestedWs ?? tenant.workspaceId;
    const headers = buildVerifiedStateFlowHeaders(
      repo.getStorageMode(),
      meta,
      resolvedWsId,
    );

    if (!webhookId) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/validation-failed",
          title: "Missing webhookId Query Parameter",
          status: 400,
          detail: "Specify ?webhookId=... to delete a webhook subscription.",
          instance: INSTANCE,
        },
        headers,
      );
    }

    const removed = await deleteWorkspaceWebhookEndpoint(
      resolvedWsId,
      webhookId,
    );
    if (!removed) {
      return buildProblemResponse(
        {
          type: "https://stateflow.local/errors/webhook-not-found",
          title: "Webhook Subscription Not Found",
          status: 404,
          detail: `Webhook '${webhookId}' was not found in workspace '${resolvedWsId}'.`,
          instance: INSTANCE,
        },
        headers,
      );
    }

    return NextResponse.json(
      { ok: true, deletedId: webhookId },
      { status: 200, headers },
    );
  });
}
