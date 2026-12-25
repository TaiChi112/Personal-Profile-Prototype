import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import {
  dispatchTestBridgeAlertAsync,
  flushBridgeAuditArchiveAsync,
  getAiBridgeHealthSnapshot,
  getAiBridgeHealthSnapshotAsync,
  pruneBridgeAuditArchiveAsync,
  resetBridgeDailyBudgetAsync,
  resetBridgeTelemetryAsync,
  resetRouteBridgeCircuitAsync,
} from "@/app/lib/ai/bridgeRuntime";
import {
  AiBridgeHealthActionSchema,
  AiBridgeHealthQuerySchema,
  buildRfc7807Response,
  evaluateAiBridgeAdminAccess,
  isRegisteredBridgeRouteKey,
} from "@/app/lib/ai/healthContract";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-AI-Bridge-Telemetry-Version": "1.0",
} as const;

async function resolveSessionRole(): Promise<string | null> {
  try {
    const session = await getServerSession();
    return session?.user?.role ?? null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const sessionRole = await resolveSessionRole();
  const access = evaluateAiBridgeAdminAccess({
    headers: request.headers,
    sessionRole,
  });

  if (!access.allowed) {
    return buildRfc7807Response({
      type: "https://ai-bridge.local/errors/forbidden-admin-access",
      title: "Admin Role or Token Required",
      status: 403,
      detail:
        access.reason ??
        "Admin privileges required to inspect AI Bridge telemetry and audit logs.",
      instance: "/api/health/ai-bridge",
    });
  }

  const { searchParams } = new URL(request.url);
  const rawRouteKey = searchParams.get("routeKey");
  const rawStatus = searchParams.get("status");
  const rawIncludeAudit = searchParams.get("includeAudit");
  const rawAuditSource = searchParams.get("auditSource");
  const rawLimit = searchParams.get("limit");

  const parsed = AiBridgeHealthQuerySchema.safeParse({
    routeKey: rawRouteKey === null ? undefined : rawRouteKey,
    status: rawStatus === null ? undefined : rawStatus,
    includeAudit: rawIncludeAudit === null ? undefined : rawIncludeAudit,
    auditSource: rawAuditSource === null ? undefined : rawAuditSource,
    limit: rawLimit === null ? undefined : rawLimit,
  });

  if (!parsed.success) {
    return buildRfc7807Response({
      type: "https://ai-bridge.local/errors/invalid-health-query",
      title: "Invalid AI Bridge Health Query",
      status: 400,
      detail: parsed.error.issues.map((issue) => issue.message).join("; "),
      instance: "/api/health/ai-bridge",
      issues: parsed.error.issues,
    });
  }

  const { routeKey, status, includeAudit, auditSource, limit } = parsed.data;
  if (routeKey) {
    const currentSnapshot = getAiBridgeHealthSnapshot();
    const existsInRuntime = currentSnapshot.routes.some(
      (entry) => entry.routeKey === routeKey,
    );
    if (!isRegisteredBridgeRouteKey(routeKey) && !existsInRuntime) {
      return buildRfc7807Response({
        type: "https://ai-bridge.local/errors/unknown-route-key",
        title: "Unknown AI Bridge Route Key",
        status: 400,
        detail: `Route key '${routeKey}' is not registered in the AI Bridge registry.`,
        instance: "/api/health/ai-bridge",
      });
    }
  }

  const snapshot = await getAiBridgeHealthSnapshotAsync({
    routeKey,
    status,
    includeAudit: includeAudit !== "false",
    auditSource,
    limit,
  });
  return NextResponse.json(snapshot, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}

export async function POST(request: NextRequest) {
  const sessionRole = await resolveSessionRole();

  const access = evaluateAiBridgeAdminAccess({
    headers: request.headers,
    sessionRole,
  });

  if (!access.allowed) {
    return buildRfc7807Response({
      type: "https://ai-bridge.local/errors/forbidden-admin-action",
      title: "Admin Role or Token Required",
      status: 403,
      detail:
        access.reason ??
        "Admin privileges required to reset AI Bridge circuits or telemetry.",
      instance: "/api/health/ai-bridge",
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return buildRfc7807Response({
      type: "https://ai-bridge.local/errors/invalid-json-payload",
      title: "Malformed JSON Request Body",
      status: 400,
      detail: "Request body must be valid JSON.",
      instance: "/api/health/ai-bridge",
    });
  }

  const parsed = AiBridgeHealthActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return buildRfc7807Response({
      type: "https://ai-bridge.local/errors/invalid-health-action",
      title: "Invalid AI Bridge Control Action",
      status: 400,
      detail: parsed.error.issues.map((issue) => issue.message).join("; "),
      instance: "/api/health/ai-bridge",
      issues: parsed.error.issues,
    });
  }

  const { action, routeKey, retentionDays } = parsed.data;
  if (routeKey) {
    const currentSnapshot = getAiBridgeHealthSnapshot();
    const existsInRuntime = currentSnapshot.routes.some(
      (entry) => entry.routeKey === routeKey,
    );
    if (!isRegisteredBridgeRouteKey(routeKey) && !existsInRuntime) {
      return buildRfc7807Response({
        type: "https://ai-bridge.local/errors/unknown-route-key",
        title: "Unknown AI Bridge Route Key",
        status: 400,
        detail: `Cannot perform '${action}' on unregistered routeKey '${routeKey}'.`,
        instance: "/api/health/ai-bridge",
      });
    }
  }

  const actor = access.authorizedBy ?? "LOCAL_DEV_BYPASS";
  let affectedRouteKeys: string[];
  let archivedCount: number | undefined;
  let deletedCount: number | undefined;
  let effectiveRetentionDays: number | undefined;
  let alertResult:
    | Awaited<ReturnType<typeof dispatchTestBridgeAlertAsync>>
    | undefined;

  if (action === "RESET_CIRCUIT") {
    affectedRouteKeys = await resetRouteBridgeCircuitAsync(routeKey, actor);
  } else if (action === "RESET_TELEMETRY") {
    affectedRouteKeys = await resetBridgeTelemetryAsync(routeKey, actor);
  } else if (action === "ARCHIVE_FLUSH") {
    archivedCount = await flushBridgeAuditArchiveAsync(actor);
    affectedRouteKeys = ["ALL"];
  } else if (action === "PRUNE_ARCHIVE") {
    const pruneResult = await pruneBridgeAuditArchiveAsync(
      retentionDays,
      actor,
    );
    deletedCount = pruneResult.deletedCount;
    effectiveRetentionDays = pruneResult.retentionDays;
    affectedRouteKeys = ["ALL"];
  } else if (action === "TEST_ALERT") {
    alertResult = await dispatchTestBridgeAlertAsync(actor);
    affectedRouteKeys = ["ALL"];
  } else {
    affectedRouteKeys = await resetBridgeDailyBudgetAsync(actor);
  }

  const snapshot = await getAiBridgeHealthSnapshotAsync();

  return NextResponse.json(
    {
      ok: true,
      actionApplied: action,
      authorizedBy: access.authorizedBy ?? "LOCAL_DEV_BYPASS",
      affectedRouteKeys,
      ...(typeof archivedCount === "number" ? { archivedCount } : {}),
      ...(typeof deletedCount === "number" ? { deletedCount } : {}),
      ...(typeof effectiveRetentionDays === "number"
        ? { retentionDays: effectiveRetentionDays }
        : {}),
      ...(alertResult ? { alertResult } : {}),
      snapshot,
    },
    {
      status: 200,
      headers: NO_STORE_HEADERS,
    },
  );
}
