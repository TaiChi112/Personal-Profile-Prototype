"use client";

import type React from "react";
import { useState } from "react";
import { AlertBanner, Badge, Button, Card } from "@/app/components/primitives";
import {
  ALL_WORKSPACE_WEBHOOK_EVENTS,
  type PublicWorkspaceWebhookEndpoint,
  type WebhookDeliveryRecord,
  type WorkspaceWebhookEventType,
} from "@/app/lib/stateflow/webhookContracts";
import type { EnterpriseRole } from "../engine/rbacEngine";
import type { StateFlowToastItem } from "../engine/types";

interface GovernanceWebhooksPanelProps {
  workspaceId: string;
  activeRole: EnterpriseRole;
  isAdmin: boolean;
  webhooks: PublicWorkspaceWebhookEndpoint[];
  deliveries: WebhookDeliveryRecord[];
  allowPrivateNet?: boolean;
  onRefresh: () => Promise<void>;
  onError: (message: string | null) => void;
  pushToast: (toast: Omit<StateFlowToastItem, "id" | "createdAt">) => void;
}

/** Outbound workspace webhook registration, test ping dispatch, and delivery audit panel. */
export const GovernanceWebhooksPanel: React.FC<
  GovernanceWebhooksPanelProps
> = ({
  workspaceId,
  activeRole,
  isAdmin,
  webhooks,
  deliveries,
  allowPrivateNet,
  onRefresh,
  onError,
  pushToast,
}) => {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<
    WorkspaceWebhookEventType[]
  >(["workflow.saved", "review.decided", "billing.fulfilled"]);
  const [submitting, setSubmitting] = useState(false);
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);

  const toggleEvent = (eventType: WorkspaceWebhookEventType) => {
    setSelectedEvents((prev) =>
      prev.includes(eventType)
        ? prev.filter((item) => item !== eventType)
        : [...prev, eventType],
    );
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEvents.length === 0) {
      onError("Select at least one lifecycle event.");
      return;
    }
    setSubmitting(true);
    setIssuedSecret(null);
    onError(null);
    try {
      const res = await fetch("/api/stateflow/webhooks/outbound", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
          "x-actor-role": activeRole,
        },
        body: JSON.stringify({
          action: "CREATE",
          workspaceId,
          label: label.trim(),
          url: url.trim(),
          subscribedEvents: selectedEvents,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        webhook: PublicWorkspaceWebhookEndpoint;
        signingSecret: string;
      };
      setIssuedSecret(data.signingSecret);
      setLabel("");
      setUrl("");
      pushToast({
        tone: "success",
        title: "Outbound Webhook Registered",
        detail: `Added '${data.webhook.label}' for ${workspaceId}. Copy signing secret now.`,
      });
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Failed to register webhook",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async (
    endpoint: PublicWorkspaceWebhookEndpoint,
  ) => {
    setSubmitting(true);
    onError(null);
    try {
      const res = await fetch("/api/stateflow/webhooks/outbound", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
          "x-actor-role": activeRole,
        },
        body: JSON.stringify({
          action: "TOGGLE",
          workspaceId,
          webhookId: endpoint.id,
          enabled: !endpoint.enabled,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to toggle webhook");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestPing = async (endpoint: PublicWorkspaceWebhookEndpoint) => {
    setSubmitting(true);
    onError(null);
    try {
      const res = await fetch("/api/stateflow/webhooks/outbound", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
          "x-actor-role": activeRole,
        },
        body: JSON.stringify({
          action: "TEST_PING",
          workspaceId,
          webhookId: endpoint.id,
          eventType: endpoint.subscribedEvents[0] ?? "workflow.saved",
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        deliveries: WebhookDeliveryRecord[];
      };
      const first = data.deliveries[0];
      pushToast({
        tone: first?.status === "delivered" ? "success" : "warning",
        title:
          first?.status === "delivered"
            ? "Webhook Ping Delivered"
            : "Webhook Ping Attempt Recorded",
        detail: first
          ? `${first.eventType} -> HTTP ${first.httpStatus ?? "ERR"} (${first.durationMs}ms)`
          : "No delivery recorded.",
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Webhook test ping failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteWebhook = async (webhookId: string) => {
    setSubmitting(true);
    onError(null);
    try {
      const res = await fetch(
        `/api/stateflow/webhooks/outbound?workspaceId=${encodeURIComponent(workspaceId)}&webhookId=${encodeURIComponent(webhookId)}`,
        {
          method: "DELETE",
          headers: {
            "x-workspace-id": workspaceId,
            "x-actor-role": activeRole,
          },
        },
      );
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to remove webhook");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplayDelivery = async (deliveryId: string) => {
    setSubmitting(true);
    onError(null);
    try {
      const res = await fetch("/api/stateflow/webhooks/outbound/replay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
          "x-actor-role": activeRole,
        },
        body: JSON.stringify({
          action: "REPLAY_ONE",
          workspaceId,
          deliveryId,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        delivery: WebhookDeliveryRecord;
      };
      pushToast({
        tone: data.delivery.status === "delivered" ? "success" : "warning",
        title:
          data.delivery.status === "delivered"
            ? "Webhook Replay Succeeded"
            : "Webhook Replay Recorded",
        detail: `${data.delivery.eventType} attempt #${data.delivery.attemptCount} -> HTTP ${data.delivery.httpStatus ?? "ERR"}`,
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to replay delivery");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplayAllDlq = async () => {
    setSubmitting(true);
    onError(null);
    try {
      const res = await fetch("/api/stateflow/webhooks/outbound/replay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
          "x-actor-role": activeRole,
        },
        body: JSON.stringify({
          action: "REPLAY_ALL_DLQ",
          workspaceId,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(problem.detail ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { replayedCount: number };
      pushToast({
        tone: data.replayedCount > 0 ? "info" : "warning",
        title: "Dead-Letter Replay Completed",
        detail: `Replayed ${data.replayedCount} dead-letter webhook deliveries.`,
      });
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Failed to replay DLQ batch",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const dlqCount = deliveries.filter(
    (d) => d.status === "dead_letter" || d.status === "failed",
  ).length;

  return (
    <div className="space-y-4" data-testid="governance-webhooks-panel">
      <Card tone="elevated" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-white">
              Register Outbound Workspace Webhook
            </h4>
            <p className="text-[11px] text-slate-400">
              Receive HMAC-SHA256 signed events via X-StateFlow-Signature:
              t=...,v1=...
            </p>
          </div>
          <Badge variant={allowPrivateNet ? "info" : "success"}>
            {allowPrivateNet
              ? "SSRF: Dev/Loopback Allowed"
              : "SSRF: Strict Public HTTPS"}
          </Badge>
        </div>

        <form onSubmit={handleCreateWebhook} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="Endpoint label (e.g. Slack FinOps)"
              value={label}
              disabled={!isAdmin || submitting}
              data-testid="webhook-label-input"
              onChange={(e) => setLabel(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="url"
              required
              placeholder="https://hooks.example.com/stateflow"
              value={url}
              disabled={!isAdmin || submitting}
              data-testid="webhook-url-input"
              onChange={(e) => setUrl(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ALL_WORKSPACE_WEBHOOK_EVENTS.map((eventType) => {
              const active = selectedEvents.includes(eventType);
              return (
                <button
                  key={eventType}
                  type="button"
                  disabled={!isAdmin || submitting}
                  onClick={() => toggleEvent(eventType)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-mono transition cursor-pointer ${
                    active
                      ? "bg-indigo-950/70 border-indigo-400/60 text-indigo-100"
                      : "bg-slate-950 border-slate-800 text-slate-400"
                  }`}
                >
                  {eventType}
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="xs"
              variant="primary"
              disabled={!isAdmin || submitting}
              data-testid="create-webhook-btn"
            >
              {submitting ? "Saving..." : "Register Webhook Endpoint"}
            </Button>
          </div>
        </form>

        {issuedSecret ? (
          <AlertBanner tone="success">
            <div data-testid="issued-webhook-secret-box" className="space-y-1">
              <div className="font-semibold">
                One-Time Webhook Signing Secret (verify X-StateFlow-Signature):
              </div>
              <code className="block break-all font-mono text-[11px] text-emerald-100">
                {issuedSecret}
              </code>
            </div>
          </AlertBanner>
        ) : null}
      </Card>

      <Card tone="subtle" className="space-y-2.5">
        <h4 className="text-xs font-bold text-white">
          Configured Endpoints ({webhooks.length})
        </h4>
        {webhooks.length === 0 ? (
          <p
            className="text-[11px] text-slate-500"
            data-testid="outbound-webhooks-empty"
          >
            No outbound webhook endpoints registered for this workspace yet.
          </p>
        ) : (
          <div className="space-y-2" data-testid="outbound-webhooks-list">
            {webhooks.map((endpoint, idx) => (
              <div
                key={endpoint.id}
                className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {endpoint.label}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {endpoint.url} ({endpoint.secretPreview})
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={endpoint.enabled ? "success" : "warning"}>
                      {endpoint.enabled ? "ACTIVE" : "PAUSED"}
                    </Badge>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={!isAdmin || submitting}
                      data-testid={
                        idx === 0
                          ? "ping-webhook-first-btn"
                          : `ping-webhook-${endpoint.id}`
                      }
                      onClick={() => void handleTestPing(endpoint)}
                    >
                      Send Test Ping
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={!isAdmin || submitting}
                      onClick={() => void handleToggleEnabled(endpoint)}
                    >
                      {endpoint.enabled ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={!isAdmin || submitting}
                      onClick={() => void handleDeleteWebhook(endpoint.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {endpoint.subscribedEvents.map((ev) => (
                    <Badge key={ev} variant="neutral">
                      {ev}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card tone="subtle" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-white">
            Webhook Delivery Audit Log ({deliveries.length})
          </h4>
          <div className="flex items-center gap-2">
            {dlqCount > 0 ? (
              <>
                <Badge variant="warning">DLQ: {dlqCount}</Badge>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={!isAdmin || submitting}
                  data-testid="replay-all-dlq-btn"
                  onClick={() => void handleReplayAllDlq()}
                >
                  Replay All DLQ
                </Button>
              </>
            ) : null}
          </div>
        </div>
        {deliveries.length === 0 ? (
          <p
            className="text-[11px] text-slate-500"
            data-testid="webhook-deliveries-empty"
          >
            No outbound webhook deliveries attempted in this session yet.
          </p>
        ) : (
          <div
            className="max-h-44 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-300"
            data-testid="webhook-deliveries-list"
          >
            {deliveries.slice(0, 12).map((del, idx) => {
              const statusColor =
                del.status === "delivered"
                  ? "text-emerald-300 shrink-0"
                  : del.status === "pending_retry"
                    ? "text-amber-300 shrink-0"
                    : "text-rose-300 shrink-0";
              return (
                <div
                  key={del.deliveryId}
                  className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 px-2 py-1.5 rounded border border-slate-800/80"
                >
                  <span className="truncate">
                    {del.eventType} {"->"} {del.endpointLabel} (Attempt{" "}
                    {del.attemptCount}/{del.maxAttempts}, {del.durationMs}ms)
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={statusColor}>
                      {del.status.toUpperCase()} HTTP {del.httpStatus ?? "ERR"}
                    </span>
                    {del.status !== "delivered" ? (
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={!isAdmin || submitting}
                        data-testid={
                          idx === 0
                            ? "replay-webhook-first-btn"
                            : `replay-webhook-${del.deliveryId}`
                        }
                        onClick={() =>
                          void handleReplayDelivery(del.deliveryId)
                        }
                      >
                        Replay
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
