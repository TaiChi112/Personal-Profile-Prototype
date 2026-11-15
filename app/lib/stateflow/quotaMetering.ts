import { buildProblemResponse } from "@/app/lib/platform/problem";
import {
  getStateFlowBillingUsageRepository,
  type MeteredOperationType,
  type StateFlowBillingUsageRepository,
  type UsageLedgerEntry,
} from "@/app/lib/stateflow/billingUsageRepository";
import {
  getStateFlowGovernanceRepository,
  type StateFlowGovernanceRepository,
} from "@/app/lib/stateflow/governanceRepository";
import {
  DEFAULT_QUOTA_WEBHOOK_COOLDOWN_MS,
  dispatchWorkspaceWebhookEvent,
} from "@/app/lib/stateflow/outboundWebhooks";
import {
  evaluateQuotaHeadroom,
  type QuotaEvaluation,
  type WorkspaceTenant,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export type { MeteredOperationType, UsageLedgerEntry };

/** Returns true unless hard quota enforcement is explicitly disabled via env. */
export function isHardQuotaLimitEnabled(): boolean {
  return process.env.STATEFLOW_QUOTA_HARD_LIMIT !== "false";
}

/** Builds standardized X-StateFlow-Quota-* response headers from a quota evaluation. */
export function buildQuotaHeaders(
  quota: QuotaEvaluation,
): Record<string, string> {
  return {
    "X-StateFlow-Quota-Limit": String(quota.quotaPoints),
    "X-StateFlow-Quota-Used": String(quota.usedPoints),
    "X-StateFlow-Quota-Remaining": String(quota.remainingPoints),
    "X-StateFlow-Quota-Percent": String(quota.utilizationPercent),
    "X-StateFlow-Quota-Status": quota.status,
  };
}

/** Returns recent usage ledger entries for a workspace, newest first. */
export async function listUsageLedgerEntries(
  workspaceId: string,
  billingRepo: StateFlowBillingUsageRepository = getStateFlowBillingUsageRepository(),
): Promise<UsageLedgerEntry[]> {
  return billingRepo.listUsageLedgerEntries(workspaceId);
}

/** Clears fallback usage ledger entries (used by reset cycles and tests). */
export function resetUsageLedger(workspaceId?: string): void {
  getStateFlowBillingUsageRepository().resetUsageSync(workspaceId);
}

export interface MeterWorkspaceOptions {
  workspaceId: string;
  costPoints: number;
  operation: MeteredOperationType;
  detail: string;
  instance: string;
  repo?: StateFlowGovernanceRepository;
  commit?: boolean;
  requireWorkspace?: boolean;
  baseHeaders?: Record<string, string>;
}

export type MeterWorkspaceResult =
  | {
      ok: true;
      workspace: WorkspaceTenant | null;
      quota: QuotaEvaluation | null;
      headers: Record<string, string>;
    }
  | {
      ok: false;
      response: Response;
    };

/**
 * Evaluates workspace quota headroom (80% soft warnings + 100% configurable 429 block),
 * optionally committing usedPoints atomically and recording to the bounded usage ledger.
 */
export async function checkAndMeterWorkspaceQuota(
  options: MeterWorkspaceOptions,
): Promise<MeterWorkspaceResult> {
  const repo = options.repo ?? getStateFlowGovernanceRepository();
  const baseHeaders = options.baseHeaders ?? {};
  const workspace = await repo.getWorkspace(options.workspaceId);

  if (!workspace) {
    if (options.requireWorkspace) {
      return {
        ok: false,
        response: buildProblemResponse(
          {
            type: "https://stateflow.local/errors/workspace-not-found",
            title: "Workspace Not Found",
            status: 404,
            detail: `Workspace '${options.workspaceId}' does not exist.`,
            instance: options.instance,
          },
          baseHeaders,
        ),
      };
    }
    return {
      ok: true,
      workspace: null,
      quota: null,
      headers: {},
    };
  }

  const headroom = evaluateQuotaHeadroom(workspace, options.costPoints);
  const preflightHeaders = buildQuotaHeaders(headroom);

  if (headroom.exceedsQuota) {
    await dispatchWorkspaceWebhookEvent({
      workspaceId: workspace.id,
      eventType: "quota.exceeded",
      deduplicateCooldownMs: DEFAULT_QUOTA_WEBHOOK_COOLDOWN_MS,
      data: {
        operation: options.operation,
        detail: options.detail,
        costPoints: options.costPoints,
        quotaPoints: workspace.quotaPoints,
        usedPoints: workspace.usedPoints,
        blocked: isHardQuotaLimitEnabled(),
      },
    });
  }

  if (headroom.exceedsQuota && isHardQuotaLimitEnabled()) {
    return {
      ok: false,
      response: buildProblemResponse(
        {
          type: "https://stateflow.local/errors/workspace-quota-exceeded",
          title: "Workspace Quota Exceeded",
          status: 429,
          detail: `Operation '${options.detail}' (${options.costPoints} pts) exceeds remaining workspace quota (${Math.max(0, workspace.quotaPoints - workspace.usedPoints)} pts left). Upgrade tier or reset usage cycle in Governance Control Plane.`,
          instance: options.instance,
        },
        {
          ...baseHeaders,
          ...preflightHeaders,
        },
      ),
    };
  }

  const shouldCommit = options.commit !== false && options.costPoints > 0;
  if (!shouldCommit) {
    return {
      ok: true,
      workspace,
      quota: evaluateQuotaHeadroom(workspace),
      headers: buildQuotaHeaders(evaluateQuotaHeadroom(workspace)),
    };
  }

  const updated =
    (await repo.updateWorkspace({
      workspaceId: workspace.id,
      usedPointsDelta: options.costPoints,
    })) ?? workspace;
  const nextQuota = evaluateQuotaHeadroom(updated);

  await getStateFlowBillingUsageRepository().appendUsageLedgerEntry({
    id: `usage-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: workspace.id,
    operation: options.operation,
    costPoints: options.costPoints,
    detail: options.detail,
    remainingPoints: nextQuota.remainingPoints,
    recordedAt: new Date().toISOString(),
  });

  if (nextQuota.softWarning && !nextQuota.exceedsQuota) {
    await dispatchWorkspaceWebhookEvent({
      workspaceId: workspace.id,
      eventType: "quota.soft_warning",
      deduplicateCooldownMs: DEFAULT_QUOTA_WEBHOOK_COOLDOWN_MS,
      data: {
        operation: options.operation,
        detail: options.detail,
        utilizationPercent: nextQuota.utilizationPercent,
        remainingPoints: nextQuota.remainingPoints,
        quotaPoints: nextQuota.quotaPoints,
      },
    });
  }

  return {
    ok: true,
    workspace: updated,
    quota: nextQuota,
    headers: buildQuotaHeaders(nextQuota),
  };
}
