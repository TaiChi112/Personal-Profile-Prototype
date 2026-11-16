"use client";

import type React from "react";
import { useCallback, useEffect, useState } from "react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  DialogModal,
  Tabs,
} from "@/app/components/primitives";
import {
  ALL_STATEFLOW_PERMISSIONS,
  canPerformAction,
  ENTERPRISE_ROLE_LABELS,
  type EnterpriseRole,
  EnterpriseRoleSchema,
  type PublicMcpGatewayToken,
  type QuotaEvaluation,
  type WorkspaceMember,
  type WorkspaceTenant,
  type WorkspaceTier,
  type WorkspaceTierSpec,
} from "../engine/rbacEngine";
import type {
  BillingCapabilityStatus,
  BillingReceipt,
} from "@/app/lib/stateflow/billingWebhook";
import type {
  PublicWorkspaceWebhookEndpoint,
  WebhookDeliveryRecord,
} from "@/app/lib/stateflow/webhookContracts";
import type { UsageLedgerEntry } from "@/app/lib/stateflow/quotaMetering";
import { useStateFlowStore } from "../store/useStateFlowStore";
import { GovernanceBillingPanel } from "./GovernanceBillingPanel";
import { McpGatewayPanel, SsoProfilePanel } from "./GovernanceMcpAndSsoPanels";
import { GovernanceWebhooksPanel } from "./GovernanceWebhooksPanel";

type ControlPlaneTab = "TENANTS" | "RBAC" | "MCP_GATEWAY" | "WEBHOOKS" | "SSO";

interface WorkspaceActorPayload {
  actorId: string;
  email?: string | null;
  displayName?: string | null;
  role: EnterpriseRole;
  authSource?: "auth_session" | "guest_header";
  authenticated?: boolean;
  enforceAuth?: boolean;
  sessionOverridesHeaders?: boolean;
}

interface WorkspaceApiPayload {
  activeWorkspace: WorkspaceTenant;
  quota: QuotaEvaluation;
  tierCatalog?: WorkspaceTierSpec[];
  usageLedger?: UsageLedgerEntry[];
  billingStatus?: BillingCapabilityStatus;
  billingReceipts?: BillingReceipt[];
  workspaces: WorkspaceTenant[];
  members: WorkspaceMember[];
  actor?: WorkspaceActorPayload;
}

interface GovernanceControlPlaneModalProps {
  open: boolean;
  onClose: () => void;
}

const ENTERPRISE_ROLES: ReadonlyArray<EnterpriseRole> = [
  "ADMIN",
  "ARCHITECT",
  "PRESALES",
  "AUDITOR",
  "CLIENT",
];

/** Enterprise Governance modal for multi-tenant isolation, RBAC preview, MCP keys, and SSO. */
export const GovernanceControlPlaneModal: React.FC<
  GovernanceControlPlaneModalProps
> = ({ open, onClose }) => {
  const activeWorkspaceId = useStateFlowStore((s) => s.activeWorkspaceId);
  const activeEnterpriseRole = useStateFlowStore((s) => s.activeEnterpriseRole);
  const setWorkspaceId = useStateFlowStore((s) => s.setWorkspaceId);
  const setEnterpriseRole = useStateFlowStore((s) => s.setEnterpriseRole);
  const setWorkspaceQuota = useStateFlowStore((s) => s.setWorkspaceQuota);
  const pushToast = useStateFlowStore((s) => s.pushToast);

  const [activeTab, setActiveTab] = useState<ControlPlaneTab>("TENANTS");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payload, setPayload] = useState<WorkspaceApiPayload | null>(null);
  const [tokens, setTokens] = useState<PublicMcpGatewayToken[]>([]);
  const [outboundWebhooks, setOutboundWebhooks] = useState<
    PublicWorkspaceWebhookEndpoint[]
  >([]);
  const [webhookDeliveries, setWebhookDeliveries] = useState<
    WebhookDeliveryRecord[]
  >([]);
  const [webhookAllowPrivateNet, setWebhookAllowPrivateNet] = useState(false);

  const [quotaDraft, setQuotaDraft] = useState<number>(5000);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState<EnterpriseRole>("ARCHITECT");

  const isAdmin = canPerformAction(activeEnterpriseRole, "workspace:admin");

  const refreshControlPlane = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = {
        "x-workspace-id": activeWorkspaceId,
        "x-actor-role": activeEnterpriseRole,
      };
      const [wsRes, tokRes, webhookRes] = await Promise.all([
        fetch(
          `/api/stateflow/workspaces?workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
          { headers, cache: "no-store" },
        ),
        fetch(
          `/api/stateflow/mcp-gateway?workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
          { headers, cache: "no-store" },
        ),
        fetch(
          `/api/stateflow/webhooks/outbound?workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
          { headers, cache: "no-store" },
        ),
      ]);

      if (!wsRes.ok) {
        const problem = (await wsRes.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(
          problem.detail ?? `Workspaces API HTTP ${wsRes.status}`,
        );
      }
      const wsJson = (await wsRes.json()) as WorkspaceApiPayload;
      setPayload(wsJson);
      setQuotaDraft(wsJson.activeWorkspace.quotaPoints);
      setWorkspaceQuota(wsJson.quota);

      if (tokRes.ok) {
        const tokJson = (await tokRes.json()) as {
          tokens: PublicMcpGatewayToken[];
        };
        setTokens(tokJson.tokens ?? []);
      }

      if (webhookRes.ok) {
        const whJson = (await webhookRes.json()) as {
          webhooks: PublicWorkspaceWebhookEndpoint[];
          deliveries: WebhookDeliveryRecord[];
          ssrfPolicy?: { allowPrivateNet?: boolean };
        };
        setOutboundWebhooks(whJson.webhooks ?? []);
        setWebhookDeliveries(whJson.deliveries ?? []);
        setWebhookAllowPrivateNet(Boolean(whJson.ssrfPolicy?.allowPrivateNet));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to load governance metadata",
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, activeEnterpriseRole, setWorkspaceQuota]);

  useEffect(() => {
    if (open) {
      void refreshControlPlane();
    }
  }, [open, refreshControlPlane]);

  const patchWorkspaceSettings = async (
    patchBody: Record<string, unknown>,
    successTitle: string,
    successDetail: string,
  ) => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/stateflow/workspaces", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": activeWorkspaceId,
          "x-actor-role": activeEnterpriseRole,
        },
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          ...patchBody,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      pushToast({
        tone: "success",
        title: successTitle,
        detail: successDetail,
      });
      await refreshControlPlane();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Workspace update failed",
      );
    }
  };

  const handleUpdateQuota = () =>
    patchWorkspaceSettings(
      { quotaPoints: quotaDraft },
      "Workspace Quota Updated",
      `Set quota to ${quotaDraft} points for ${activeWorkspaceId}.`,
    );

  const handleUpgradeTier = (tier: WorkspaceTier) =>
    patchWorkspaceSettings(
      { tier },
      "Workspace Tier Updated",
      `Switched ${activeWorkspaceId} to ${tier} plan.`,
    );

  const handleResetUsageCycle = () =>
    patchWorkspaceSettings(
      { resetUsage: true },
      "Usage Cycle Reset",
      `Cleared metered points counter for ${activeWorkspaceId}.`,
    );

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await fetch("/api/stateflow/workspaces", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": activeWorkspaceId,
          "x-actor-role": activeEnterpriseRole,
        },
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          email: memberEmail.trim(),
          displayName: memberName.trim(),
          role: memberRole,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      setMemberEmail("");
      setMemberName("");
      pushToast({
        tone: "success",
        title: "Member Role Saved",
        detail: `Assigned ${memberRole} access in ${activeWorkspaceId}.`,
      });
      await refreshControlPlane();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save member");
    }
  };

  return (
    <DialogModal
      open={open}
      onClose={onClose}
      titleId="governance-control-plane-title"
      title="Enterprise Governance & Multi-Tenant RBAC"
      subtitle="Tenant isolation, role-based access preview, scoped MCP keys, and SSO configuration"
      dialogTestId="governance-control-plane-modal"
      closeTestId="close-governance-modal-btn"
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs<ControlPlaneTab>
            ariaLabel="Governance Control Plane Sections"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: "TENANTS", label: "Workspaces & Quotas" },
              { id: "RBAC", label: "RBAC Matrix & Members" },
              { id: "MCP_GATEWAY", label: "MCP Gateway Keys" },
              { id: "WEBHOOKS", label: "Outbound Webhooks" },
              { id: "SSO", label: "Enterprise SSO" },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={payload?.actor?.authenticated ? "success" : "info"}
              data-testid="governance-auth-source-badge"
            >
              {payload?.actor?.authenticated
                ? `Session: ${payload.actor.email ?? payload.actor.actorId}`
                : "Guest Demo Mode"}
            </Badge>
            <Badge variant="accent">
              Tenant: {payload?.activeWorkspace.slug ?? activeWorkspaceId}
            </Badge>
            <Badge variant={isAdmin ? "success" : "warning"}>
              Role: {activeEnterpriseRole}
            </Badge>
            <a
              href={
                payload?.actor?.authenticated
                  ? "/api/auth/signout"
                  : "/api/auth/signin"
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
            >
              {payload?.actor?.authenticated ? "Sign Out" : "Sign In"}
            </a>
          </div>
        </div>

        {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

        {!isAdmin ? (
          <AlertBanner tone="warning">
            Active preview role ({activeEnterpriseRole}) lacks workspace:admin.
            Tenant quota edits, member provisioning, and MCP token issuance are
            enforced as read-only (403 on API). Switch back to ADMIN under RBAC
            to unlock.
          </AlertBanner>
        ) : null}

        {activeTab === "TENANTS" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(payload?.workspaces ?? []).map((ws) => {
                const selected = ws.id === activeWorkspaceId;
                return (
                  <Card
                    key={ws.id}
                    tone={selected ? "accent" : "subtle"}
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        {ws.name}
                      </span>
                      <Badge variant={selected ? "accent" : "neutral"}>
                        {ws.tier}
                      </Badge>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400">
                      {ws.id}
                    </p>
                    <p className="text-xs text-slate-300">
                      Quota: {ws.usedPoints} / {ws.quotaPoints} pts
                    </p>
                    <Button
                      size="xs"
                      variant={selected ? "secondary" : "outline"}
                      data-testid={`switch-workspace-${ws.id}`}
                      onClick={() => setWorkspaceId(ws.id)}
                    >
                      {selected ? "Active Workspace" : "Switch Tenant"}
                    </Button>
                  </Card>
                );
              })}
            </div>

            {payload?.activeWorkspace ? (
              <Card tone="elevated" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      Active Tenant Quota Ceiling (
                      {payload.activeWorkspace.name})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Utilization: {payload.quota.utilizationPercent}% (
                      {payload.quota.remainingPoints} pts remaining)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      aria-label="Quota points limit"
                      min={100}
                      max={1000000}
                      value={quotaDraft}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setQuotaDraft(Number(e.target.value) || 100)
                      }
                      className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                    />
                    <Button
                      size="xs"
                      variant="primary"
                      disabled={!isAdmin || loading}
                      onClick={() => void handleUpdateQuota()}
                    >
                      Save Quota
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      data-testid="reset-usage-cycle-btn"
                      disabled={!isAdmin || loading}
                      onClick={() => void handleResetUsageCycle()}
                    >
                      Reset Cycle
                    </Button>
                  </div>
                </div>

                <div
                  aria-label="Workspace Quota Utilization Bar"
                  className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                >
                  <div
                    className={`h-full transition-all ${
                      payload.quota.exceedsQuota
                        ? "bg-rose-500"
                        : payload.quota.softWarning
                          ? "bg-amber-400"
                          : "bg-emerald-500"
                    }`}
                    style={{ width: `${payload.quota.utilizationPercent}%` }}
                  />
                </div>

                {payload.tierCatalog && payload.tierCatalog.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {payload.tierCatalog.map((spec) => {
                      const isCurrentTier =
                        payload.activeWorkspace.tier === spec.tier;
                      return (
                        <button
                          key={spec.tier}
                          type="button"
                          data-testid={`upgrade-tier-${spec.tier}`}
                          disabled={!isAdmin || loading || isCurrentTier}
                          onClick={() => void handleUpgradeTier(spec.tier)}
                          className={`text-left rounded-lg border px-2.5 py-2 text-[11px] transition cursor-pointer disabled:cursor-not-allowed ${
                            isCurrentTier
                              ? "bg-indigo-950/60 border-indigo-500/50 text-indigo-100"
                              : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{spec.label}</span>
                            <span className="font-mono text-cyan-300">
                              {spec.defaultQuotaPoints.toLocaleString()} pts
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {isCurrentTier
                              ? "Current Plan"
                              : spec.monthlyPriceLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {payload.usageLedger && payload.usageLedger.length > 0 ? (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Recent Metered Operations
                    </div>
                    <div className="max-h-24 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-300">
                      {payload.usageLedger.slice(0, 5).map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between bg-slate-950/60 px-2 py-1 rounded border border-slate-800/80"
                        >
                          <span className="truncate">{entry.detail}</span>
                          <span className="text-amber-300 shrink-0 ml-2">
                            -{entry.costPoints} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </Card>
            ) : null}

            {payload?.activeWorkspace ? (
              <GovernanceBillingPanel
                workspaceId={payload.activeWorkspace.id}
                activeTier={payload.activeWorkspace.tier}
                activeRole={activeEnterpriseRole}
                isAdmin={isAdmin}
                billingStatus={payload.billingStatus}
                billingReceipts={payload.billingReceipts ?? []}
                onCompleted={refreshControlPlane}
                onError={setErrorMsg}
                pushToast={pushToast}
              />
            ) : null}
          </div>
        ) : null}

        {activeTab === "RBAC" ? (
          <div className="space-y-4">
            <Card tone="elevated" className="space-y-3">
              <div>
                <h4 className="text-xs font-bold text-white">
                  Live 5-Role Persona Preview Switcher
                </h4>
                <p className="text-[11px] text-slate-400">
                  Switch active studio role immediately to verify UI locks and
                  backend 403 RFC 7807 enforcement.
                </p>
              </div>
              {payload?.actor?.sessionOverridesHeaders ? (
                <AlertBanner tone="info">
                  Server-verified Auth.js membership ({payload.actor.role}) is
                  enforced for {payload.actor.email}. Persona header overrides
                  are locked while signed in.
                </AlertBanner>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {ENTERPRISE_ROLES.map((role) => (
                  <Button
                    key={role}
                    size="xs"
                    disabled={Boolean(payload?.actor?.sessionOverridesHeaders)}
                    variant={
                      activeEnterpriseRole === role ? "primary" : "outline"
                    }
                    data-testid={`select-role-${role}`}
                    onClick={() => setEnterpriseRole(role)}
                  >
                    {ENTERPRISE_ROLE_LABELS[role]} ({role})
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                {ALL_STATEFLOW_PERMISSIONS.map((item) => {
                  const allowed = canPerformAction(
                    activeEnterpriseRole,
                    item.permission,
                  );
                  return (
                    <div
                      key={item.permission}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-slate-200 truncate">
                        {item.label}
                      </span>
                      <Badge variant={allowed ? "success" : "danger"}>
                        {allowed ? "ALLOW" : "LOCK"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card tone="subtle" className="space-y-3">
              <h4 className="text-xs font-bold text-white">
                Workspace Members ({payload?.members.length ?? 0})
              </h4>
              <div className="space-y-1.5">
                {(payload?.members ?? []).map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-white">
                        {member.displayName}
                      </span>{" "}
                      <span className="text-slate-400">({member.email})</span>
                    </div>
                    <Badge variant="info">{member.role}</Badge>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleAddMember}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1"
              >
                <input
                  type="email"
                  required
                  placeholder="member@company.com"
                  value={memberEmail}
                  disabled={!isAdmin}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Display Name"
                  value={memberName}
                  disabled={!isAdmin}
                  onChange={(e) => setMemberName(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                />
                <select
                  aria-label="Member Role"
                  value={memberRole}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setMemberRole(EnterpriseRoleSchema.parse(e.target.value))
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {ENTERPRISE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <Button type="submit" size="xs" disabled={!isAdmin}>
                  Add / Update Member
                </Button>
              </form>
            </Card>
          </div>
        ) : null}

        {activeTab === "MCP_GATEWAY" ? (
          <McpGatewayPanel
            activeWorkspaceId={activeWorkspaceId}
            activeEnterpriseRole={activeEnterpriseRole}
            isAdmin={isAdmin}
            tokens={tokens}
            onRefresh={refreshControlPlane}
            onError={setErrorMsg}
            onToast={pushToast}
          />
        ) : null}

        {activeTab === "WEBHOOKS" ? (
          <GovernanceWebhooksPanel
            workspaceId={activeWorkspaceId}
            activeRole={activeEnterpriseRole}
            isAdmin={isAdmin}
            webhooks={outboundWebhooks}
            deliveries={webhookDeliveries}
            allowPrivateNet={webhookAllowPrivateNet}
            onRefresh={refreshControlPlane}
            onError={setErrorMsg}
            pushToast={pushToast}
          />
        ) : null}

        {activeTab === "SSO" ? (
          <SsoProfilePanel
            activeWorkspaceId={activeWorkspaceId}
            activeEnterpriseRole={activeEnterpriseRole}
            isAdmin={isAdmin}
            workspace={payload?.activeWorkspace}
            onRefresh={refreshControlPlane}
            onError={setErrorMsg}
            onToast={pushToast}
          />
        ) : null}
      </div>
    </DialogModal>
  );
};
