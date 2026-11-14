import { getBridgeArchiveRepository } from "@/app/lib/ai/auditArchive";
import {
  dispatchTestBridgeAlertAsync,
  flushBridgeAuditArchiveAsync,
  getAiBridgeHealthSnapshotAsync,
  pruneBridgeAuditArchiveAsync,
} from "@/app/lib/ai/bridgeRuntime";
import {
  getAiBridgeAlertingPolicy,
  getUtcDateKey,
} from "@/app/lib/ai/healthContract";
import { getBridgeStateStore } from "@/app/lib/ai/stateStore";

export interface MaintenanceCliReport {
  timestamp: string;
  check?: {
    persistenceDriver: string;
    persistenceConnected: boolean;
    archiveDriver: string;
    archiveConnected: boolean;
    archivedEventCount: number;
    hotAuditEventCount: number;
  };
  flushedCount?: number;
  pruned?: {
    deletedCount: number;
    retentionDays: number;
  };
  testAlert?: {
    delivered: boolean;
    suppressed: boolean;
    channels: string[];
    deliveredChannels: string[];
  };
  summary?: {
    status: string;
    dateKey: string;
    tokensUsed: number;
    dailyTokenLimit: number;
    estimatedCostUsd: number;
    dailyCostUsdLimit: number;
    budgetUtilizationPct: number;
    openCircuits: number;
    alertingEnabled: boolean;
    alertChannels: string[];
  };
}

function parseDaysFlag(argv: string[]): number | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg.startsWith("--days=")) {
      const value = Number(arg.slice("--days=".length));
      if (Number.isFinite(value) && value >= 1 && value <= 365) {
        return Math.floor(value);
      }
      throw new Error(`Invalid --days value '${arg}'; expected integer 1-365`);
    }
    if (arg === "--days" && argv[i + 1]) {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value) && value >= 1 && value <= 365) {
        return Math.floor(value);
      }
      throw new Error(
        `Invalid --days value '${argv[i + 1]}'; expected integer 1-365`,
      );
    }
  }
  return undefined;
}

export async function runMaintenanceCli(
  argv: string[],
): Promise<MaintenanceCliReport> {
  const args = new Set(argv);
  const runCheck = args.has("--check") || argv.length === 0;
  const runFlush = args.has("--flush");
  const runPrune = args.has("--prune");
  const runTestAlert = args.has("--test-alert");
  const runSummary = args.has("--summary") || argv.length === 0;

  const policy = getAiBridgeAlertingPolicy();
  const explicitDays = parseDaysFlag(argv);
  const retentionDays = explicitDays ?? policy.retentionDays;
  const report: MaintenanceCliReport = {
    timestamp: new Date().toISOString(),
  };

  if (runCheck) {
    const store = getBridgeStateStore();
    const archive = getBridgeArchiveRepository();
    await store.getDailyUsage(getUtcDateKey());
    await store.listAuditEvents(1);
    const archiveStatus = await archive.getArchiveStatus();
    const persistenceStatus = store.getPersistenceStatus();
    report.check = {
      persistenceDriver: persistenceStatus.driver,
      persistenceConnected: persistenceStatus.connected,
      archiveDriver: archiveStatus.driver,
      archiveConnected: archiveStatus.connected,
      archivedEventCount: archiveStatus.archivedEventCount,
      hotAuditEventCount: persistenceStatus.auditEventCount,
    };
  }

  if (runFlush) {
    report.flushedCount = await flushBridgeAuditArchiveAsync("CLI_MAINTENANCE");
  }

  if (runPrune) {
    report.pruned = await pruneBridgeAuditArchiveAsync(
      retentionDays,
      "CLI_MAINTENANCE",
    );
  }

  if (runTestAlert) {
    const alertResult = await dispatchTestBridgeAlertAsync("CLI_MAINTENANCE");
    report.testAlert = {
      delivered: alertResult.delivered,
      suppressed: alertResult.suppressed,
      channels: alertResult.channels,
      deliveredChannels: alertResult.deliveredChannels,
    };
  }

  if (runSummary) {
    const snapshot = await getAiBridgeHealthSnapshotAsync({
      includeAudit: false,
    });
    report.summary = {
      status: snapshot.status,
      dateKey: snapshot.finops.dateKey,
      tokensUsed: snapshot.finops.tokensUsed,
      dailyTokenLimit: snapshot.finops.dailyTokenLimit,
      estimatedCostUsd: snapshot.finops.estimatedCostUsd,
      dailyCostUsdLimit: snapshot.finops.dailyCostUsdLimit,
      budgetUtilizationPct: snapshot.finops.budgetUtilizationPct,
      openCircuits: snapshot.summary.openCircuits,
      alertingEnabled: snapshot.alerting.enabled,
      alertChannels: snapshot.alerting.channels,
    };
  }

  return report;
}

if (import.meta.main) {
  runMaintenanceCli(process.argv.slice(2))
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[ai-bridge-maintenance] ${message}`);
      process.exit(1);
    });
}
