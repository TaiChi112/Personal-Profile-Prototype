import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildProblemResponse,
  parseJsonWithSchema,
} from "@/app/lib/platform/problem";
import { getStateFlowGovernanceRepository } from "@/app/lib/stateflow/governanceRepository";
import {
  listWebhookDeliveries,
  replayAllDeadLetterDeliveries,
  replayWebhookDelivery,
} from "@/app/lib/stateflow/outboundWebhooks";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";

const INSTANCE = "/api/stateflow/webhooks/outbound/replay";

const ReplayOneSchema = z.object({
  action: z.literal("REPLAY_ONE").default("REPLAY_ONE"),
  workspaceId: z.string().trim().min(1).max(120).optional(),
  deliveryId: z.string().trim().min(1).max(120),
});

const ReplayAllDlqSchema = z.object({
  action: z.literal("REPLAY_ALL_DLQ"),
  workspaceId: z.string().trim().min(1).max(120).optional(),
});

const ReplayWebhookRequestSchema = z.union([
  ReplayAllDlqSchema,
  ReplayOneSchema,
]);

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
      ReplayWebhookRequestSchema,
      {
        instance: INSTANCE,
        invalidJsonType: "https://stateflow.local/errors/invalid-json",
        invalidPayloadType: "https://stateflow.local/errors/validation-failed",
        invalidPayloadTitle: "Invalid Webhook Replay Payload",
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

    const responseHeaders = buildVerifiedStateFlowHeaders(
      storageMode,
      meta,
      targetWorkspaceId,
    );

    if (parsed.data.action === "REPLAY_ALL_DLQ") {
      const replayed = await replayAllDeadLetterDeliveries({
        workspaceId: targetWorkspaceId,
      });
      return NextResponse.json(
        {
          ok: true,
          replayedCount: replayed.length,
          replayed,
          deliveries: await listWebhookDeliveries(targetWorkspaceId),
        },
        { status: 200, headers: responseHeaders },
      );
    }

    const res = await replayWebhookDelivery({
      workspaceId: targetWorkspaceId,
      deliveryId: parsed.data.deliveryId,
    });
    if (!res.ok) {
      return buildProblemResponse(
        {
          type:
            res.status === 404
              ? "https://stateflow.local/errors/webhook-delivery-not-found"
              : "https://stateflow.local/errors/webhook-replay-invalid",
          title:
            res.status === 404
              ? "Webhook Delivery Not Found"
              : "Webhook Replay Unavailable",
          status: res.status,
          detail: res.detail,
          instance: INSTANCE,
        },
        responseHeaders,
      );
    }

    return NextResponse.json(
      {
        ok: true,
        delivery: res.delivery,
        deliveries: await listWebhookDeliveries(targetWorkspaceId),
      },
      { status: 200, headers: responseHeaders },
    );
  });
}
