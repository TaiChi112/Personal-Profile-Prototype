"use client";

import type React from "react";
import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@/app/components/primitives";
import {
  type EnterpriseRole,
  type PublicMcpGatewayToken,
  type QuotaEvaluation,
  type SsoProvider,
  SsoProviderSchema,
  type StateFlowPermission,
  type WorkspaceTenant,
} from "../engine/rbacEngine";

const SSO_PROVIDERS: ReadonlyArray<{ id: SsoProvider; label: string }> = [
  { id: "NONE", label: "Local Studio Session" },
  { id: "OKTA_OIDC", label: "Okta OIDC" },
  { id: "AZURE_AD_SAML", label: "Azure AD SAML 2.0" },
  { id: "GOOGLE_WORKSPACE", label: "Google Workspace OIDC" },
];

type ToastTrigger = (toast: {
  tone: "info" | "success" | "warning" | "error";
  title: string;
  description?: string;
}) => void;

interface McpGatewayPanelProps {
  activeWorkspaceId: string;
  activeEnterpriseRole: EnterpriseRole;
  isAdmin: boolean;
  tokens: PublicMcpGatewayToken[];
  onRefresh: () => Promise<void>;
  onError: (message: string | null) => void;
  onToast: ToastTrigger;
}

/** Tab panel for issuing, verifying, and revoking SHA-256 hashed MCP Gateway keys. */
export const McpGatewayPanel: React.FC<McpGatewayPanelProps> = ({
  activeWorkspaceId,
  activeEnterpriseRole,
  isAdmin,
  tokens,
  onRefresh,
  onError,
  onToast,
}) => {
  const [tokenLabel, setTokenLabel] = useState("CI Spec Sync Agent");
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);
  const [gatewayVerifyLog, setGatewayVerifyLog] = useState<string | null>(null);

  const handleIssueToken = async () => {
    onError(null);
    setGatewayVerifyLog(null);
    try {
      const scopes: StateFlowPermission[] = [
        "workflow:read",
        "mcp:execute",
        "compliance:export",
      ];
      const res = await fetch("/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": activeWorkspaceId,
          "x-actor-role": activeEnterpriseRole,
        },
        body: JSON.stringify({
          action: "ISSUE_TOKEN",
          workspaceId: activeWorkspaceId,
          label: tokenLabel.trim() || "MCP Gateway Key",
          scopes,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { tokenSecret: string };
      setIssuedSecret(data.tokenSecret);
      onToast({
        tone: "success",
        title: "MCP Token Issued",
        description: "Copy secret now; only SHA-256 hash is stored.",
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to issue token");
    }
  };

  const handleVerifyGatewayCall = async () => {
    if (!issuedSecret) return;
    onError(null);
    try {
      const res = await fetch("/api/stateflow/mcp-gateway", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issuedSecret}`,
          "x-workspace-id": activeWorkspaceId,
        },
        body: JSON.stringify({
          action: "INVOKE_TOOL",
          workspaceId: activeWorkspaceId,
          toolName: "sync_stateflow_graph",
          costPoints: 15,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        detail?: string;
        toolName?: string;
        quota?: QuotaEvaluation;
      };
      if (!res.ok) {
        throw new Error(body.detail ?? `HTTP ${res.status}`);
      }
      setGatewayVerifyLog(
        `Verified ${body.toolName ?? "tool"} (-15 pts). Remaining quota: ${body.quota?.remainingPoints ?? "?"} pts.`,
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Gateway invocation failed");
    }
  };

  const handleRevokeToken = async (tokenId: string) => {
    onError(null);
    try {
      const res = await fetch(
        `/api/stateflow/mcp-gateway?tokenId=${encodeURIComponent(tokenId)}&workspaceId=${encodeURIComponent(activeWorkspaceId)}`,
        {
          method: "DELETE",
          headers: {
            "x-workspace-id": activeWorkspaceId,
            "x-actor-role": activeEnterpriseRole,
          },
        },
      );
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      onToast({
        tone: "info",
        title: "MCP Token Revoked",
        description: `Revoked key ${tokenId}.`,
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Revoke failed");
    }
  };

  return (
    <div className="space-y-4">
      <Card tone="elevated" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-white">
              Scoped MCP Gateway Token Issuance
            </h4>
            <p className="text-[11px] text-slate-400">
              Raw secrets are never persisted; only SHA-256 digests are stored.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="MCP Token Label"
              data-testid="mcp-token-label-input"
              value={tokenLabel}
              disabled={!isAdmin}
              onChange={(e) => setTokenLabel(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <Button
              size="xs"
              variant="primary"
              data-testid="issue-mcp-token-btn"
              disabled={!isAdmin}
              onClick={() => void handleIssueToken()}
            >
              Issue Scoped Token
            </Button>
          </div>
        </div>

        {issuedSecret ? (
          <div
            data-testid="issued-mcp-secret-box"
            className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-emerald-300">
                One-Time MCP Bearer Secret (Copy Now)
              </span>
              <Button
                size="xs"
                variant="secondary"
                data-testid="test-mcp-gateway-btn"
                onClick={() => void handleVerifyGatewayCall()}
              >
                Test Gateway Tool (-15 pts)
              </Button>
            </div>
            <code className="block text-xs font-mono text-emerald-100 break-all">
              {issuedSecret}
            </code>
            {gatewayVerifyLog ? (
              <p
                data-testid="mcp-gateway-verify-log"
                className="text-xs text-emerald-200"
              >
                {gatewayVerifyLog}
              </p>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card tone="subtle" className="space-y-2">
        <h4 className="text-xs font-bold text-white">
          Active &amp; Revoked Workspace Tokens ({tokens.length})
        </h4>
        {tokens.length === 0 ? (
          <p className="text-xs text-slate-400">
            No MCP gateway keys issued for this workspace yet.
          </p>
        ) : (
          <div className="space-y-1.5">
            {tokens.map((tok) => (
              <div
                key={tok.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-white">
                    {tok.label}{" "}
                    <span className="font-mono text-slate-400">
                      ({tok.tokenPrefix})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Scopes: {tok.scopes.join(", ")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={tok.revoked ? "danger" : "success"}>
                    {tok.revoked ? "REVOKED" : "ACTIVE"}
                  </Badge>
                  {!tok.revoked ? (
                    <Button
                      size="xs"
                      variant="danger"
                      disabled={!isAdmin}
                      onClick={() => void handleRevokeToken(tok.id)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

interface SsoProfilePanelProps {
  activeWorkspaceId: string;
  activeEnterpriseRole: EnterpriseRole;
  isAdmin: boolean;
  workspace?: WorkspaceTenant;
  onRefresh: () => Promise<void>;
  onError: (message: string | null) => void;
  onToast: ToastTrigger;
}

/** Tab panel for workspace OIDC / SAML 2.0 identity provider settings. */
export const SsoProfilePanel: React.FC<SsoProfilePanelProps> = ({
  activeWorkspaceId,
  activeEnterpriseRole,
  isAdmin,
  workspace,
  onRefresh,
  onError,
  onToast,
}) => {
  const [ssoProvider, setSsoProvider] = useState<SsoProvider>(
    workspace?.ssoProvider ?? "NONE",
  );
  const [ssoDomain, setSsoDomain] = useState(workspace?.ssoDomain ?? "");
  const [ssoIssuerUrl, setSsoIssuerUrl] = useState(
    workspace?.ssoIssuerUrl ?? "",
  );
  const [ssoEnabled, setSsoEnabled] = useState(workspace?.ssoEnabled ?? false);

  useEffect(() => {
    if (!workspace) return;
    setSsoProvider(workspace.ssoProvider);
    setSsoDomain(workspace.ssoDomain ?? "");
    setSsoIssuerUrl(workspace.ssoIssuerUrl ?? "");
    setSsoEnabled(workspace.ssoEnabled);
  }, [workspace]);

  const handleSaveSso = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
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
          ssoProvider,
          ssoDomain,
          ssoIssuerUrl,
          ssoEnabled,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      onToast({
        tone: "success",
        title: "Enterprise SSO Updated",
        description: `Saved ${ssoProvider} profile for ${activeWorkspaceId}.`,
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "SSO save failed");
    }
  };

  return (
    <Card tone="elevated">
      <form onSubmit={handleSaveSso} className="space-y-3">
        <h4 className="text-xs font-bold text-white">
          Identity Provider &amp; SAML / OIDC Profile
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs text-slate-300">
            <span>SSO Provider</span>
            <select
              value={ssoProvider}
              disabled={!isAdmin}
              onChange={(e) =>
                setSsoProvider(SsoProviderSchema.parse(e.target.value))
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            >
              {SSO_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Verified Corporate Domain</span>
            <input
              type="text"
              value={ssoDomain}
              disabled={!isAdmin}
              placeholder="acme-studio.io"
              onChange={(e) => setSsoDomain(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </label>
        </div>
        <label className="block space-y-1 text-xs text-slate-300">
          <span>IdP Issuer / Metadata URL</span>
          <input
            type="url"
            value={ssoIssuerUrl}
            disabled={!isAdmin}
            placeholder="https://idp.company.com/oauth2/default"
            onChange={(e) => setSsoIssuerUrl(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
          />
        </label>
        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={ssoEnabled}
              disabled={!isAdmin}
              onChange={(e) => setSsoEnabled(e.target.checked)}
            />
            Enforce Enterprise SSO for workspace API sessions
          </label>
          <Button type="submit" size="xs" disabled={!isAdmin}>
            Save SSO Profile
          </Button>
        </div>
      </form>
    </Card>
  );
};
