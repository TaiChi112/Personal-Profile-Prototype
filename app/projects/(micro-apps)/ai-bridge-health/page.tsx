"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  BellRing,
  CheckCircle2,
  Clock,
  Database,
  DollarSign,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { MicroAppShell } from "@/app/components/layout/MicroAppShell";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  StatCard,
} from "@/app/components/primitives";
import type { AiBridgeHealthSnapshot } from "@/app/lib/ai/healthContract";

type StatusFilter = "ALL" | "OPEN" | "CLOSED";
type AuditSource = "hot" | "archive";
type BridgeControlAction =
  | "RESET_CIRCUIT"
  | "RESET_TELEMETRY"
  | "ARCHIVE_FLUSH"
  | "RESET_DAILY_BUDGET"
  | "PRUNE_ARCHIVE"
  | "TEST_ALERT";

export default function AiBridgeHealthDashboardPage() {
  const [snapshot, setSnapshot] = useState<AiBridgeHealthSnapshot | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [auditRouteFilter, setAuditRouteFilter] = useState<string>("ALL");
  const [auditSource, setAuditSource] = useState<AuditSource>("hot");
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [adminToken, setAdminToken] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastActionNote, setLastActionNote] = useState<string | null>(null);

  const fetchSnapshot = useCallback(
    async (filter: StatusFilter, source: AuditSource) => {
      setIsLoading(true);
      setErrorBanner(null);
      try {
        const response = await fetch(
          `/api/health/ai-bridge?status=${encodeURIComponent(filter)}&auditSource=${encodeURIComponent(source)}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );
        if (!response.ok) {
          const problem = (await response.json()) as { detail?: string };
          throw new Error(problem.detail ?? `HTTP ${response.status}`);
        }
        const data = (await response.json()) as AiBridgeHealthSnapshot;
        setSnapshot(data);
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Failed to fetch AI Bridge health",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchSnapshot(statusFilter, auditSource);
  }, [fetchSnapshot, statusFilter, auditSource]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      void fetchSnapshot(statusFilter, auditSource);
    }, 5_000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchSnapshot, statusFilter, auditSource]);

  const executeControlAction = async (
    action: BridgeControlAction,
    routeKey?: string,
  ) => {
    setIsMutating(true);
    setErrorBanner(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (adminToken.trim().length > 0) {
        headers["x-ai-bridge-admin-token"] = adminToken.trim();
      }
      const response = await fetch("/api/health/ai-bridge", {
        method: "POST",
        headers,
        body: JSON.stringify(routeKey ? { action, routeKey } : { action }),
      });
      if (!response.ok) {
        const problem = (await response.json()) as { detail?: string };
        throw new Error(problem.detail ?? `HTTP ${response.status}`);
      }
      const result = (await response.json()) as {
        actionApplied: string;
        authorizedBy?: string;
        affectedRouteKeys: string[];
        archivedCount?: number;
        deletedCount?: number;
        retentionDays?: number;
        alertResult?: {
          delivered?: boolean;
          channels?: string[];
        };
        snapshot: AiBridgeHealthSnapshot;
      };
      const archivedSuffix =
        typeof result.archivedCount === "number"
          ? ` | ${result.archivedCount} archived`
          : "";
      const prunedSuffix =
        typeof result.deletedCount === "number"
          ? ` | pruned ${result.deletedCount} (${result.retentionDays ?? 30}d)`
          : "";
      const alertSuffix = result.alertResult
        ? ` | channels: ${(result.alertResult.channels ?? []).join(",") || "noop"}`
        : "";
      setLastActionNote(
        `${result.actionApplied} applied to ${routeKey ?? `${result.affectedRouteKeys.length} routes`}${result.authorizedBy ? ` (${result.authorizedBy})` : ""}${archivedSuffix}${prunedSuffix}${alertSuffix}`,
      );
      if (statusFilter === "ALL" && auditSource === "hot") {
        setSnapshot(result.snapshot);
      } else {
        await fetchSnapshot(statusFilter, auditSource);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to execute bridge action",
      );
    } finally {
      setIsMutating(false);
    }
  };

  const globalStatus = snapshot?.status ?? "DEGRADED";
  const globalStatusVariant =
    globalStatus === "HEALTHY"
      ? "success"
      : globalStatus === "CRITICAL"
        ? "danger"
        : "warning";

  return (
    <MicroAppShell
      title="AI Bridge Health Observatory"
      subtitle="Real-time Circuit Breaker state, Fallback diagnostics, Server PII Firewall metrics, and latency across all registered LLM routes."
      statusLabel={globalStatus}
      statusVariant={globalStatusVariant}
      statusTestId="ai-bridge-global-status"
      backHref="/projects/stateflow-ai"
      backLabel="StateFlow"
      headerActions={
        <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
      }
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Global Control Toolbar */}
        <Card className="p-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void fetchSnapshot(statusFilter, auditSource)}
            disabled={isLoading}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Refresh Snapshot
          </Button>

          <Button
            type="button"
            variant={autoRefresh ? "primary" : "outline"}
            onClick={() => setAutoRefresh((prev) => !prev)}
          >
            <Clock className="w-3.5 h-3.5" />
            Auto-Refresh (5s): {autoRefresh ? "ON" : "OFF"}
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={() => void executeControlAction("RESET_CIRCUIT")}
            disabled={isMutating}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All Circuits
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={() => void executeControlAction("RESET_TELEMETRY")}
            disabled={isMutating}
          >
            Reset Telemetry
          </Button>

          <Button
            type="button"
            variant="secondary"
            data-testid="flush-archive-btn"
            onClick={() => void executeControlAction("ARCHIVE_FLUSH")}
            disabled={isMutating}
          >
            <Archive className="w-3.5 h-3.5" />
            Flush Archive
          </Button>

          <Button
            type="button"
            variant="outline"
            data-testid="reset-budget-btn"
            onClick={() => void executeControlAction("RESET_DAILY_BUDGET")}
            disabled={isMutating}
          >
            <DollarSign className="w-3.5 h-3.5" />
            Reset Daily Budget
          </Button>

          <Button
            type="button"
            variant="outline"
            data-testid="test-alert-btn"
            onClick={() => void executeControlAction("TEST_ALERT")}
            disabled={isMutating}
          >
            <BellRing className="w-3.5 h-3.5" />
            Send Test Alert
          </Button>

          <Button
            type="button"
            variant="danger"
            data-testid="prune-archive-btn"
            onClick={() => void executeControlAction("PRUNE_ARCHIVE")}
            disabled={isMutating}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Prune Archive ({snapshot?.alerting.retentionDays ?? 30}d)
          </Button>
        </Card>

        {/* Environment Readiness & Feedback */}
        <Card className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center gap-1.5 font-mono">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span>Gemini API Key:</span>
              <span
                data-testid="env-gemini-status"
                className={
                  snapshot?.environment.geminiKeyConfigured
                    ? "text-emerald-600 font-semibold"
                    : "text-amber-600 font-semibold"
                }
              >
                {snapshot?.environment.geminiKeyConfigured
                  ? "CONFIGURED"
                  : "MISSING (FALLBACK READY)"}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span>LINE GLM Key:</span>
              <span
                data-testid="env-glm-status"
                className={
                  snapshot?.environment.glmKeyConfigured
                    ? "text-emerald-600 font-semibold"
                    : "text-amber-600 font-semibold"
                }
              >
                {snapshot?.environment.glmKeyConfigured
                  ? "CONFIGURED"
                  : "MISSING (FALLBACK READY)"}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Admin Guard:</span>
              <span
                data-testid="env-admin-guard-status"
                className={
                  snapshot?.environment.adminGuardEnforced
                    ? "text-indigo-600 font-semibold"
                    : "text-emerald-600 font-semibold"
                }
              >
                {snapshot?.environment.adminGuardEnforced
                  ? "ENFORCED"
                  : "LOCAL_DEV_OPEN"}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono">
              <Database className="w-3.5 h-3.5 text-slate-500" />
              <span>State Store:</span>
              <span
                data-testid="env-persistence-status"
                className={
                  snapshot?.persistence.driver === "redis" &&
                  snapshot.persistence.connected
                    ? "text-emerald-600 font-semibold"
                    : snapshot?.persistence.driver === "redis"
                      ? "text-amber-600 font-semibold"
                      : "text-slate-700 dark:text-slate-300 font-semibold"
                }
              >
                {snapshot?.persistence.driver === "redis"
                  ? snapshot.persistence.connected
                    ? "REDIS_SYNCED"
                    : "REDIS_FAIL_OPEN"
                  : "MEMORY_RING_BUFFER"}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono">
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              <span>Cold Archive:</span>
              <span
                data-testid="env-archive-status"
                className={
                  snapshot?.archive.driver === "prisma" &&
                  snapshot.archive.connected
                    ? "text-emerald-600 font-semibold"
                    : snapshot?.archive.driver === "prisma"
                      ? "text-amber-600 font-semibold"
                      : "text-slate-700 dark:text-slate-300 font-semibold"
                }
              >
                {snapshot?.archive.driver === "prisma"
                  ? snapshot.archive.connected
                    ? "PRISMA_ARCHIVE_SYNCED"
                    : "PRISMA_FAIL_OPEN"
                  : snapshot?.archive.driver === "memory"
                    ? "MEMORY_ARCHIVE"
                    : "ARCHIVE_DISABLED"}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono">
              <BellRing className="w-3.5 h-3.5 text-slate-500" />
              <span>Alerting:</span>
              <span
                data-testid="env-alerting-status"
                className={
                  snapshot?.alerting.enabled
                    ? "text-emerald-600 font-semibold"
                    : "text-slate-700 dark:text-slate-300 font-semibold"
                }
              >
                {snapshot?.alerting.enabled
                  ? `ACTIVE (${snapshot.alerting.channels.join(", ").toUpperCase()})`
                  : "NOOP_LOCAL"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="password"
              controlSize="sm"
              data-testid="admin-token-input"
              aria-label="Optional Admin Token"
              value={adminToken}
              onChange={(e) => setAdminToken(e.target.value)}
              placeholder="Optional Admin Token (x-ai-bridge-admin-token)"
              className="font-mono w-64"
            />

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
              {(["ALL", "OPEN", "CLOSED"] as const).map((tab) => (
                <Button
                  key={tab}
                  type="button"
                  size="xs"
                  variant={statusFilter === tab ? "primary" : "ghost"}
                  onClick={() => setStatusFilter(tab)}
                  className="font-mono"
                >
                  {tab}
                </Button>
              ))}
            </div>
          </div>
        </Card>

        {errorBanner ? (
          <AlertBanner
            tone="danger"
            icon={<AlertTriangle className="w-4 h-4" />}
          >
            {errorBanner}
          </AlertBanner>
        ) : null}

        {lastActionNote ? (
          <AlertBanner
            tone="success"
            data-testid="ai-bridge-action-note"
            className="font-mono"
            icon={<CheckCircle2 className="w-4 h-4" />}
          >
            {lastActionNote}
          </AlertBanner>
        ) : null}

        {/* FinOps Daily Budget Quota Card */}
        <Card
          data-testid="finops-budget-card"
          className="p-5 space-y-3 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                FinOps Daily Budget Guardrail (
                {snapshot?.finops.dateKey ?? "UTC"})
              </h2>
              <Badge
                variant={
                  snapshot?.finops.isBudgetExceeded
                    ? "danger"
                    : snapshot?.finops.enforced
                      ? "success"
                      : "neutral"
                }
              >
                {snapshot?.finops.isBudgetExceeded
                  ? "BUDGET_EXCEEDED"
                  : snapshot?.finops.enforced
                    ? "GUARD_ACTIVE"
                    : "UNENFORCED"}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-600 dark:text-slate-300">
              <span data-testid="finops-tokens-used">
                Tokens: {(snapshot?.finops.tokensUsed ?? 0).toLocaleString()} /{" "}
                {(snapshot?.finops.dailyTokenLimit ?? 0).toLocaleString()}
              </span>
              <span data-testid="finops-estimated-cost">
                Est. Cost: $
                {(snapshot?.finops.estimatedCostUsd ?? 0).toFixed(4)} / $
                {(snapshot?.finops.dailyCostUsdLimit ?? 0).toFixed(2)}
              </span>
              <span>{snapshot?.finops.budgetUtilizationPct ?? 0}% used</span>
            </div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
            <div
              data-testid="finops-usage-bar"
              className={`h-full transition-all ${
                (snapshot?.finops.budgetUtilizationPct ?? 0) >= 100
                  ? "bg-rose-600"
                  : (snapshot?.finops.budgetUtilizationPct ?? 0) >= 70
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }`}
              style={{
                width: `${Math.min(100, Math.max(0, snapshot?.finops.budgetUtilizationPct ?? 0))}%`,
              }}
            />
          </div>
        </Card>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <StatCard
            label="Tracked Routes"
            value={snapshot?.summary.totalRoutes ?? 0}
            valueTestId="kpi-total-routes"
            valueClassName="font-mono text-2xl"
          />
          <StatCard
            label="Open Circuits"
            value={snapshot?.summary.openCircuits ?? 0}
            valueTestId="kpi-open-circuits"
            valueClassName={`font-mono text-2xl ${
              (snapshot?.summary.openCircuits ?? 0) > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          />
          <StatCard
            label="Total Requests"
            value={snapshot?.summary.totalRequests ?? 0}
            valueTestId="kpi-total-requests"
            valueClassName="font-mono text-2xl"
          />
          <StatCard
            label="PII Tokens Redacted"
            value={snapshot?.summary.totalPiiRedacted ?? 0}
            valueTestId="kpi-pii-redacted"
            valueClassName="font-mono text-2xl text-indigo-600 dark:text-indigo-400"
          />
          <StatCard
            label="Avg Latency"
            value={`${snapshot?.summary.avgLatencyMs ?? 0} ms`}
            valueTestId="kpi-avg-latency"
            valueClassName="font-mono text-2xl"
          />
        </div>

        {/* Per-Route Health Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshot?.routes.map((route) => {
            const isOpen = route.circuit.state === "OPEN";
            return (
              <Card
                key={route.routeKey}
                data-testid={`route-card-${route.routeKey}`}
                className="p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Server className="w-4 h-4 text-blue-600" />
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                        {route.routeKey}
                      </span>
                      <Badge variant="neutral">{route.provider}</Badge>
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {route.endpoint}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {route.description}
                    </p>
                  </div>

                  <Badge variant={isOpen ? "danger" : "success"}>
                    {isOpen ? (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    {route.circuit.state}
                  </Badge>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-mono">
                  <div>
                    <div className="text-slate-400">Requests</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {route.telemetry.totalRequests}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Live / Fallback</div>
                    <div className="font-semibold">
                      <span className="text-emerald-600">
                        {route.telemetry.liveSuccessCount}
                      </span>
                      {" / "}
                      <span className="text-amber-600">
                        {route.telemetry.fallbackCount}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">PII Masked</div>
                    <div className="font-semibold text-indigo-600">
                      {route.telemetry.piiRedactedCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Tokens / Latency</div>
                    <div className="font-semibold">
                      {route.telemetry.totalTokens.toLocaleString()} /{" "}
                      {route.telemetry.avgLatencyMs} ms
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500">
                  <div>
                    Failures: {route.circuit.failures}/
                    {route.circuit.failureThreshold}
                    {route.circuit.remainingCooldownMs > 0
                      ? ` | Cooldown: ${Math.ceil(route.circuit.remainingCooldownMs / 1000)}s`
                      : ""}
                    {route.telemetry.lastFallbackReason
                      ? ` | Last Reason: ${route.telemetry.lastFallbackReason}`
                      : ""}
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    data-testid={`reset-circuit-${route.routeKey}`}
                    onClick={() =>
                      void executeControlAction("RESET_CIRCUIT", route.routeKey)
                    }
                    disabled={isMutating}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Circuit
                  </Button>
                </div>
              </Card>
            );
          })}

          {snapshot && snapshot.routes.length === 0 ? (
            <EmptyState
              className="col-span-full py-10"
              title={`No routes match filter status ${statusFilter}.`}
            />
          ) : null}
        </div>

        {/* Zero-Raw-PII Recent Audit Trail */}
        <Card
          data-testid="ai-bridge-audit-section"
          className="p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Recent Audit Trail (Zero Raw PII)
              </h2>
              <Badge data-testid="audit-event-count">
                {auditSource === "archive"
                  ? `${snapshot?.archive.archivedEventCount ?? 0} archived`
                  : `${snapshot?.persistence.auditEventCount ?? 0} total buffered`}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                controlSize="sm"
                data-testid="audit-source-select"
                aria-label="Audit Source"
                value={auditSource}
                onChange={(e) => setAuditSource(e.target.value as AuditSource)}
                className="font-mono w-auto"
                options={[
                  { value: "hot", label: "HOT BUFFER" },
                  { value: "archive", label: "COLD ARCHIVE" },
                ]}
              />

              <Select
                controlSize="sm"
                data-testid="audit-route-filter"
                aria-label="Audit Route Filter"
                value={auditRouteFilter}
                onChange={(e) => setAuditRouteFilter(e.target.value)}
                className="font-mono w-auto"
              >
                <option value="ALL">ALL ROUTES</option>
                {snapshot?.routes.map((route) => (
                  <option key={route.routeKey} value={route.routeKey}>
                    {route.routeKey}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {(() => {
            const auditRows = (snapshot?.recentAuditEvents ?? []).filter(
              (ev) =>
                auditRouteFilter === "ALL"
                  ? true
                  : ev.routeKey === auditRouteFilter,
            );
            if (auditRows.length === 0) {
              return (
                <EmptyState title="No audit events recorded yet for this filter." />
              );
            }
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Route</th>
                      <th className="py-2 pr-3">Outcome / PII</th>
                      <th className="py-2 pr-3">Tokens</th>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-900">
                    {auditRows.slice(0, 20).map((ev) => (
                      <tr
                        key={ev.id}
                        data-testid={`audit-row-${ev.eventType}`}
                        className="text-slate-700 dark:text-slate-300"
                      >
                        <td className="py-2 pr-3 font-semibold">
                          {ev.eventType}
                        </td>
                        <td className="py-2 pr-3">{ev.routeKey}</td>
                        <td className="py-2 pr-3">
                          {ev.outcome
                            ? `${ev.outcome}${ev.fallbackReason ? ` (${ev.fallbackReason})` : ""}`
                            : ev.piiRedactedCount
                              ? `${ev.piiRedactedCount} redacted`
                              : "-"}
                        </td>
                        <td className="py-2 pr-3">
                          {typeof ev.totalTokens === "number" &&
                          ev.totalTokens > 0
                            ? ev.totalTokens.toLocaleString()
                            : "-"}
                        </td>
                        <td className="py-2 pr-3">{ev.actor ?? "SYSTEM"}</td>
                        <td className="py-2 text-slate-500">
                          {ev.detail ?? "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </Card>
      </div>
    </MicroAppShell>
  );
}
