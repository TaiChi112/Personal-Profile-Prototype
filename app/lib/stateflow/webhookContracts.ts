import { z } from "zod";

export const MAX_WEBHOOK_ENDPOINTS_PER_WORKSPACE = 10;
export const MAX_DELIVERIES_PER_WORKSPACE = 40;

export const WorkspaceWebhookEventTypeSchema = z.enum([
  "workflow.saved",
  "review.decided",
  "billing.fulfilled",
  "quota.soft_warning",
  "quota.exceeded",
]);
export type WorkspaceWebhookEventType = z.infer<
  typeof WorkspaceWebhookEventTypeSchema
>;

export const ALL_WORKSPACE_WEBHOOK_EVENTS: ReadonlyArray<WorkspaceWebhookEventType> =
  [
    "workflow.saved",
    "review.decided",
    "billing.fulfilled",
    "quota.soft_warning",
    "quota.exceeded",
  ];

export type WebhookDeliveryStatus =
  | "delivered"
  | "pending_retry"
  | "dead_letter"
  | "failed";

export interface PublicWorkspaceWebhookEndpoint {
  id: string;
  workspaceId: string;
  label: string;
  url: string;
  subscribedEvents: WorkspaceWebhookEventType[];
  secretPreview: string;
  enabled: boolean;
  createdAt: string;
  lastDeliveryAt: string | null;
}

export interface StoredWorkspaceWebhookEndpoint
  extends PublicWorkspaceWebhookEndpoint {
  signingSecret: string;
}

export interface WorkspaceWebhookEnvelope {
  id: string;
  eventType: WorkspaceWebhookEventType;
  workspaceId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface WebhookDeliveryRecord {
  deliveryId: string;
  workspaceId: string;
  webhookId: string;
  endpointLabel: string;
  targetUrl: string;
  eventId: string;
  eventType: WorkspaceWebhookEventType;
  status: WebhookDeliveryStatus;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  httpStatus: number | null;
  durationMs: number;
  errorDetail: string | null;
  payloadJson: WorkspaceWebhookEnvelope | null;
  attemptedAt: string;
}
