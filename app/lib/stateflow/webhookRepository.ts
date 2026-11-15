import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { z } from "zod";
import { sha256Hex } from "@/app/lib/platform/cryptoAudit";
import type { PlatformStorageMode } from "@/app/lib/platform/resilientRepo";
import { ResilientStateFlowWebhookRepository } from "@/app/lib/stateflow/prismaWebhookAdapter";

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

function resolveWebhookEncryptionKey(): Buffer {
  const rawKey =
    process.env.STATEFLOW_WEBHOOK_ENCRYPTION_KEY?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    "stateflow-dev-webhook-encryption-key-v1";
  return createHash("sha256").update(rawKey, "utf8").digest();
}

/** Encrypts a raw webhook signing secret using AES-256-GCM before PostgreSQL persistence. */
export function encryptWebhookSecret(rawSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    resolveWebhookEncryptionKey(),
    iv,
  );
  const ciphertext = Buffer.concat([
    cipher.update(rawSecret, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

/** Decrypts a stored AES-256-GCM webhook signing secret for outbound HMAC-SHA256 signing. */
export function decryptWebhookSecret(encodedSecret: string): string {
  const parts = encodedSecret.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted webhook secret envelope.");
  }
  const iv = Buffer.from(parts[1], "hex");
  const authTag = Buffer.from(parts[2], "hex");
  const ciphertext = Buffer.from(parts[3], "hex");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    resolveWebhookEncryptionKey(),
    iv,
  );
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

export function hashWebhookSecret(rawSecret: string): string {
  return sha256Hex(rawSecret);
}

export interface StateFlowWebhookRepository {
  getStorageMode(): PlatformStorageMode;
  listEndpoints(workspaceId: string): Promise<StoredWorkspaceWebhookEndpoint[]>;
  getEndpoint(
    workspaceId: string,
    webhookId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint | null>;
  createEndpoint(
    endpoint: StoredWorkspaceWebhookEndpoint,
  ): Promise<StoredWorkspaceWebhookEndpoint>;
  toggleEndpoint(
    workspaceId: string,
    webhookId: string,
    enabled: boolean,
  ): Promise<StoredWorkspaceWebhookEndpoint | null>;
  deleteEndpoint(workspaceId: string, webhookId: string): Promise<boolean>;
  touchEndpointLastDelivery(
    workspaceId: string,
    webhookId: string,
    attemptedAt: string,
  ): Promise<void>;
  upsertDelivery(record: WebhookDeliveryRecord): Promise<WebhookDeliveryRecord>;
  getDeliveryById(
    workspaceId: string,
    deliveryId: string,
  ): Promise<WebhookDeliveryRecord | null>;
  listDeliveries(workspaceId: string): Promise<WebhookDeliveryRecord[]>;
  listDueRetryDeliveries(
    nowIso: string,
    limit?: number,
  ): Promise<WebhookDeliveryRecord[]>;
  resetWebhooksSync(workspaceId?: string): void;
}

function cloneEndpoint(
  endpoint: StoredWorkspaceWebhookEndpoint,
): StoredWorkspaceWebhookEndpoint {
  return {
    ...endpoint,
    subscribedEvents: [...endpoint.subscribedEvents],
  };
}

function cloneDelivery(record: WebhookDeliveryRecord): WebhookDeliveryRecord {
  return {
    ...record,
    payloadJson: record.payloadJson ? { ...record.payloadJson } : null,
  };
}

/** Deterministic in-memory repository for webhook subscriptions, retry state, and delivery audits. */
export class MemoryStateFlowWebhookRepository
  implements StateFlowWebhookRepository
{
  private endpointsByWorkspace = new Map<
    string,
    StoredWorkspaceWebhookEndpoint[]
  >();
  private deliveriesByWorkspace = new Map<string, WebhookDeliveryRecord[]>();

  getStorageMode(): PlatformStorageMode {
    return "memory_fallback";
  }

  async listEndpoints(
    workspaceId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint[]> {
    return (this.endpointsByWorkspace.get(workspaceId) ?? []).map(
      cloneEndpoint,
    );
  }

  async getEndpoint(
    workspaceId: string,
    webhookId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint | null> {
    const match = (this.endpointsByWorkspace.get(workspaceId) ?? []).find(
      (item) => item.id === webhookId,
    );
    return match ? cloneEndpoint(match) : null;
  }

  async createEndpoint(
    endpoint: StoredWorkspaceWebhookEndpoint,
  ): Promise<StoredWorkspaceWebhookEndpoint> {
    const prev = this.endpointsByWorkspace.get(endpoint.workspaceId) ?? [];
    const copy = cloneEndpoint(endpoint);
    this.endpointsByWorkspace.set(endpoint.workspaceId, [copy, ...prev]);
    return cloneEndpoint(copy);
  }

  async toggleEndpoint(
    workspaceId: string,
    webhookId: string,
    enabled: boolean,
  ): Promise<StoredWorkspaceWebhookEndpoint | null> {
    const list = this.endpointsByWorkspace.get(workspaceId) ?? [];
    const target = list.find((item) => item.id === webhookId);
    if (!target) return null;
    target.enabled = enabled;
    return cloneEndpoint(target);
  }

  async deleteEndpoint(
    workspaceId: string,
    webhookId: string,
  ): Promise<boolean> {
    const list = this.endpointsByWorkspace.get(workspaceId) ?? [];
    const next = list.filter((item) => item.id !== webhookId);
    if (next.length === list.length) return false;
    this.endpointsByWorkspace.set(workspaceId, next);
    return true;
  }

  async touchEndpointLastDelivery(
    workspaceId: string,
    webhookId: string,
    attemptedAt: string,
  ): Promise<void> {
    const list = this.endpointsByWorkspace.get(workspaceId) ?? [];
    const target = list.find((item) => item.id === webhookId);
    if (target) {
      target.lastDeliveryAt = attemptedAt;
    }
  }

  async upsertDelivery(
    record: WebhookDeliveryRecord,
  ): Promise<WebhookDeliveryRecord> {
    const prev = this.deliveriesByWorkspace.get(record.workspaceId) ?? [];
    const filtered = prev.filter(
      (item) => item.deliveryId !== record.deliveryId,
    );
    const copy = cloneDelivery(record);
    const next = [copy, ...filtered].slice(0, MAX_DELIVERIES_PER_WORKSPACE);
    this.deliveriesByWorkspace.set(record.workspaceId, next);
    return cloneDelivery(copy);
  }

  async getDeliveryById(
    workspaceId: string,
    deliveryId: string,
  ): Promise<WebhookDeliveryRecord | null> {
    const match = (this.deliveriesByWorkspace.get(workspaceId) ?? []).find(
      (item) => item.deliveryId === deliveryId,
    );
    return match ? cloneDelivery(match) : null;
  }

  async listDeliveries(workspaceId: string): Promise<WebhookDeliveryRecord[]> {
    return (this.deliveriesByWorkspace.get(workspaceId) ?? []).map(
      cloneDelivery,
    );
  }

  async listDueRetryDeliveries(
    nowIso: string,
    limit = 20,
  ): Promise<WebhookDeliveryRecord[]> {
    const nowMs = Date.parse(nowIso);
    const due: WebhookDeliveryRecord[] = [];
    for (const deliveries of this.deliveriesByWorkspace.values()) {
      for (const item of deliveries) {
        if (
          item.status === "pending_retry" &&
          item.nextRetryAt &&
          Date.parse(item.nextRetryAt) <= nowMs
        ) {
          due.push(cloneDelivery(item));
          if (due.length >= limit) {
            return due;
          }
        }
      }
    }
    return due;
  }

  resetWebhooksSync(workspaceId?: string): void {
    if (!workspaceId) {
      this.endpointsByWorkspace.clear();
      this.deliveriesByWorkspace.clear();
      return;
    }
    this.endpointsByWorkspace.delete(workspaceId);
    this.deliveriesByWorkspace.delete(workspaceId);
  }
}

declare global {
  var __stateflowWebhookRepo: StateFlowWebhookRepository | undefined;
}

export function getStateFlowWebhookRepository(): StateFlowWebhookRepository {
  if (!globalThis.__stateflowWebhookRepo) {
    globalThis.__stateflowWebhookRepo =
      new ResilientStateFlowWebhookRepository();
  }
  return globalThis.__stateflowWebhookRepo;
}

export function setStateFlowWebhookRepository(
  repo: StateFlowWebhookRepository | null,
): void {
  globalThis.__stateflowWebhookRepo = repo ?? undefined;
}
