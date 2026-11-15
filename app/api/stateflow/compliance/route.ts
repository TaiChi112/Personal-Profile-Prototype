import {
  buildStateFlowProblem,
  ComplianceEvidenceRequestSchema,
} from "@/app/lib/stateflow/contracts";
import { checkAndMeterWorkspaceQuota } from "@/app/lib/stateflow/quotaMetering";
import { getStateFlowReviewRepository } from "@/app/lib/stateflow/reviewRepository";
import {
  authorizeStateFlowRequest,
  buildVerifiedStateFlowHeaders,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";
import { METERED_OPERATION_COSTS } from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";
import {
  buildComplianceEvidencePack,
  formatCompliancePackMarkdown,
  formatTraceabilityMatrixCsv,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/complianceEngine";
import type {
  ApprovalAuditEvent,
  ChangeOrderDelta,
  SowBaseline,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return runWithStrictDbGuard("/api/stateflow/compliance", async () => {
    const authz = await authorizeStateFlowRequest(request, {
      instance: "/api/stateflow/compliance",
      permission: "compliance:export",
    });
    if (!authz.ok) return authz.response;

    const { tenant, meta } = authz;
    let json: unknown;
    try {
      json = await request.json();
    } catch {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-json",
        title: "Malformed JSON Payload",
        status: 400,
        detail: "Request body is not valid JSON.",
        instance: "/api/stateflow/compliance",
      });
    }

    const parsed = ComplianceEvidenceRequestSchema.safeParse(json);
    if (!parsed.success) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-compliance-payload",
        title: "Invalid Compliance Evidence Request",
        status: 400,
        detail: "Compliance evidence request payload failed schema validation.",
        instance: "/api/stateflow/compliance",
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const hasExplicitWs =
      Boolean(json && typeof json === "object" && "workspaceId" in json) &&
      typeof (json as { workspaceId?: unknown }).workspaceId === "string";
    const targetWorkspaceId = hasExplicitWs
      ? data.workspaceId
      : tenant.workspaceId;

    let effectiveMeta = meta;
    if (targetWorkspaceId !== tenant.workspaceId) {
      const targetAuthz = await authorizeStateFlowRequest(request, {
        instance: "/api/stateflow/compliance",
        permission: "compliance:export",
        workspaceIdOverride: targetWorkspaceId,
      });
      if (!targetAuthz.ok) return targetAuthz.response;
      effectiveMeta = targetAuthz.meta;
    }

    const preset =
      WORKFLOW_PRESETS[data.presetId] ?? WORKFLOW_PRESETS.ecommerce;
    const repo = getStateFlowReviewRepository();

    let resolvedBaseline: SowBaseline | undefined = data.baseline;
    let resolvedChangeOrders: ChangeOrderDelta[] = data.changeOrders;
    let resolvedAuditEvents: ApprovalAuditEvent[] = data.auditEvents ?? [];
    let canRecordAuditOnReview = false;

    if (data.reviewToken) {
      const pin = request.headers.get("x-stateflow-review-pin") ?? undefined;
      const pkg = await repo.getByToken(data.reviewToken, pin);
      if (pkg && !pkg.requiresPin) {
        resolvedBaseline = resolvedBaseline ?? pkg.baseline;
        if (resolvedChangeOrders.length === 0 && pkg.changeOrder) {
          resolvedChangeOrders = [pkg.changeOrder];
        }
        if (resolvedAuditEvents.length === 0 && pkg.auditEvents) {
          resolvedAuditEvents = pkg.auditEvents;
        }
        canRecordAuditOnReview = true;
      } else if (pkg && pin && (await repo.verifyPin(data.reviewToken, pin))) {
        resolvedBaseline = resolvedBaseline ?? pkg.baseline;
        if (resolvedChangeOrders.length === 0 && pkg.changeOrder) {
          resolvedChangeOrders = [pkg.changeOrder];
        }
        if (resolvedAuditEvents.length === 0 && pkg.auditEvents) {
          resolvedAuditEvents = pkg.auditEvents;
        }
        canRecordAuditOnReview = true;
      }
    }

    const pack = buildComplianceEvidencePack({
      workflowId: data.workflowId,
      preset,
      workspaceId: targetWorkspaceId,
      nodes: data.nodes,
      edges: data.edges,
      businessRequirements: data.businessRequirements,
      baseline: resolvedBaseline,
      changeOrders: resolvedChangeOrders,
      auditEvents: resolvedAuditEvents,
      ciTestReceipt: data.ciTestReceipt,
      auditorName: data.auditorName,
    });

    let recordedAuditEvent: ApprovalAuditEvent | null = null;
    if (data.reviewToken && canRecordAuditOnReview && repo.appendAuditEvent) {
      recordedAuditEvent = await repo.appendAuditEvent(data.reviewToken, {
        eventType: "COMPLIANCE_PACK_EXPORTED",
        actorUserId: data.auditorName,
        actorRole: "AUDITOR",
        metadataJson: {
          manifestSha256: pack.manifestSha256,
          format: data.format,
          brCoveragePercent: pack.coverage.brCoveragePercent,
          guardCoveragePercent: pack.coverage.guardCoveragePercent,
          chainValid: pack.auditVerification.valid,
        },
      });
    }

    const quotaMeter = await checkAndMeterWorkspaceQuota({
      workspaceId: targetWorkspaceId,
      costPoints: METERED_OPERATION_COSTS.COMPLIANCE_EXPORT,
      operation: "COMPLIANCE_EXPORT",
      detail: `Compliance Pack (${data.format})`,
      instance: "/api/stateflow/compliance",
      commit: true,
    });
    if (!quotaMeter.ok) return quotaMeter.response;

    const baseHeaders = {
      ...buildVerifiedStateFlowHeaders(
        repo.getStorageMode(),
        effectiveMeta,
        targetWorkspaceId,
      ),
      ...quotaMeter.headers,
      "X-Compliance-Manifest-Sha256": pack.manifestSha256,
    };

    if (data.format === "markdown") {
      const md = formatCompliancePackMarkdown(pack);
      return new Response(md, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${preset.workflowSlug}-compliance.md"`,
        },
      });
    }

    if (data.format === "csv") {
      const csv = formatTraceabilityMatrixCsv(pack);
      return new Response(csv, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${preset.workflowSlug}-traceability.csv"`,
        },
      });
    }

    return Response.json(
      {
        ok: true,
        pack,
        recordedAuditEvent,
      },
      {
        status: 200,
        headers: baseHeaders,
      },
    );
  });
}
