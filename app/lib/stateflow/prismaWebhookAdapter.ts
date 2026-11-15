import {
  DEFAULT_PLATFORM_DB_TIMEOUT_MS,
  isStrictDbMode,
  type PlatformStorageMode,
  withDbFallback,
} from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";
import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  hashWebhookSecret,
  MAX_DELIVERIES_PER_WORKSPACE,
  MemoryStateFlowWebhookRepository,
  type StateFlowWebhookRepository,
  type StoredWorkspaceWebhookEndpoint,
  type WebhookDeliveryRecord,
  type WebhookDeliveryStatus,
  type WorkspaceWebhookEnvelope,
  type WorkspaceWebhookEventType,
  WorkspaceWebhookEventTypeSchema,
} from "@/app/lib/stateflow/webhookRepository";

export interface PrismaWebhookEndpointRow {
  id: string;
  workspaceId: string;
  label: string;
  url: string;
  secretHash: string;
  encryptedSecret: string;
  secretPreview: string;
  subscribedEventsJson: unknown;
  enabled: boolean;
  createdAt: Date | string;
  lastDeliveryAt: Date | string | null;
}

export interface PrismaWebhookDeliveryRow {
  deliveryId: string;
  workspaceId: string;
  webhookId: string;
  endpointLabel: string;
  targetUrl: string;
  eventId: string;
  eventType: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: Date | string | null;
  httpStatus: number | null;
  durationMs: number;
  errorDetail: string | null;
  payloadJson: unknown;
  attemptedAt: Date | string;
}

export interface PrismaWebhookClientLike {
  stateFlowWebhookEndpoint: {
    findMany(args?: unknown): Promise<PrismaWebhookEndpointRow[]>;
    findFirst(args: unknown): Promise<PrismaWebhookEndpointRow | null>;
    create(args: unknown): Promise<PrismaWebhookEndpointRow>;
    update(args: unknown): Promise<PrismaWebhookEndpointRow>;
    updateMany(args: unknown): Promise<{ count: number }>;
    deleteMany(args: unknown): Promise<{ count: number }>;
  };
  stateFlowWebhookDelivery: {
    upsert(args: unknown): Promise<PrismaWebhookDeliveryRow>;
    findFirst(args: unknown): Promise<PrismaWebhookDeliveryRow | null>;
    findMany(args: unknown): Promise<PrismaWebhookDeliveryRow[]>;
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function parseSubscribedEvents(raw: unknown): WorkspaceWebhookEventType[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => WorkspaceWebhookEventTypeSchema.safeParse(item))
    .filter((parsed) => parsed.success)
    .map((parsed) => parsed.data);
}

function mapEndpointRow(
  row: PrismaWebhookEndpointRow,
): StoredWorkspaceWebhookEndpoint {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    label: row.label,
    url: row.url,
    subscribedEvents: parseSubscribedEvents(row.subscribedEventsJson),
    secretPreview: row.secretPreview,
    signingSecret: decryptWebhookSecret(row.encryptedSecret),
    enabled: row.enabled,
    createdAt: toIso(row.createdAt),
    lastDeliveryAt: row.lastDeliveryAt ? toIso(row.lastDeliveryAt) : null,
  };
}

function parsePayloadEnvelope(raw: unknown): WorkspaceWebhookEnvelope | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const parsedType = WorkspaceWebhookEventTypeSchema.safeParse(obj.eventType);
  if (
    typeof obj.id !== "string" ||
    !parsedType.success ||
    typeof obj.workspaceId !== "string" ||
    typeof obj.timestamp !== "string" ||
    !obj.data ||
    typeof obj.data !== "object"
  ) {
    return null;
  }
  return {
    id: obj.id,
    eventType: parsedType.data,
    workspaceId: obj.workspaceId,
    timestamp: obj.timestamp,
    data: obj.data as Record<string, unknown>,
  };
}

function mapDeliveryRow(row: PrismaWebhookDeliveryRow): WebhookDeliveryRecord {
  return {
    deliveryId: row.deliveryId,
    workspaceId: row.workspaceId,
    webhookId: row.webhookId,
    endpointLabel: row.endpointLabel,
    targetUrl: row.targetUrl,
    eventId: row.eventId,
    eventType: row.eventType as WorkspaceWebhookEventType,
    status: row.status as WebhookDeliveryStatus,
    attemptCount: row.attemptCount,
    maxAttempts: row.maxAttempts,
    nextRetryAt: row.nextRetryAt ? toIso(row.nextRetryAt) : null,
    httpStatus: row.httpStatus,
    durationMs: row.durationMs,
    errorDetail: row.errorDetail,
    payloadJson: parsePayloadEnvelope(row.payloadJson),
    attemptedAt: toIso(row.attemptedAt),
  };
}

/** Prisma-backed repository for outbound webhook subscriptions and delivery retry queues. */
export class PrismaStateFlowWebhookRepository
  implements StateFlowWebhookRepository
{
  constructor(private readonly prisma: PrismaWebhookClientLike) {}

  getStorageMode(): PlatformStorageMode {
    return "prisma_postgres";
  }

  async listEndpoints(
    workspaceId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint[]> {
    const rows = await this.prisma.stateFlowWebhookEndpoint.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapEndpointRow);
  }

  async getEndpoint(
    workspaceId: string,
    webhookId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint | null> {
    const row = await this.prisma.stateFlowWebhookEndpoint.findFirst({
      where: { id: webhookId, workspaceId },
    });
    return row ? mapEndpointRow(row) : null;
  }

  async createEndpoint(
    endpoint: StoredWorkspaceWebhookEndpoint,
  ): Promise<StoredWorkspaceWebhookEndpoint> {
    const row = await this.prisma.stateFlowWebhookEndpoint.create({
      data: {
        id: endpoint.id,
        workspaceId: endpoint.workspaceId,
        label: endpoint.label,
        url: endpoint.url,
        secretHash: hashWebhookSecret(endpoint.signingSecret),
        encryptedSecret: encryptWebhookSecret(endpoint.signingSecret),
        secretPreview: endpoint.secretPreview,
        subscribedEventsJson: endpoint.subscribedEvents,
        enabled: endpoint.enabled,
        createdAt: new Date(endpoint.createdAt),
        lastDeliveryAt: endpoint.lastDeliveryAt
          ? new Date(endpoint.lastDeliveryAt)
          : null,
      },
    });
    return mapEndpointRow(row);
  }

  async toggleEndpoint(
    workspaceId: string,
    webhookId: string,
    enabled: boolean,
  ): Promise<StoredWorkspaceWebhookEndpoint | null> {
    const result = await this.prisma.stateFlowWebhookEndpoint.updateMany({
      where: { id: webhookId, workspaceId },
      data: { enabled },
    });
    if (result.count === 0) return null;
    return this.getEndpoint(workspaceId, webhookId);
  }

  async deleteEndpoint(
    workspaceId: string,
    webhookId: string,
  ): Promise<boolean> {
    const result = await this.prisma.stateFlowWebhookEndpoint.deleteMany({
      where: { id: webhookId, workspaceId },
    });
    return result.count > 0;
  }

  async touchEndpointLastDelivery(
    workspaceId: string,
    webhookId: string,
    attemptedAt: string,
  ): Promise<void> {
    await this.prisma.stateFlowWebhookEndpoint.updateMany({
      where: { id: webhookId, workspaceId },
      data: { lastDeliveryAt: new Date(attemptedAt) },
    });
  }

  async upsertDelivery(
    record: WebhookDeliveryRecord,
  ): Promise<WebhookDeliveryRecord> {
    const row = await this.prisma.stateFlowWebhookDelivery.upsert({
      where: { deliveryId: record.deliveryId },
      create: {
        deliveryId: record.deliveryId,
        workspaceId: record.workspaceId,
        webhookId: record.webhookId,
        endpointLabel: record.endpointLabel,
        targetUrl: record.targetUrl,
        eventId: record.eventId,
        eventType: record.eventType,
        status: record.status,
        attemptCount: record.attemptCount,
        maxAttempts: record.maxAttempts,
        nextRetryAt: record.nextRetryAt ? new Date(record.nextRetryAt) : null,
        httpStatus: record.httpStatus,
        durationMs: record.durationMs,
        errorDetail: record.errorDetail,
        payloadJson: record.payloadJson ?? undefined,
        attemptedAt: new Date(record.attemptedAt),
      },
      update: {
        status: record.status,
        attemptCount: record.attemptCount,
        maxAttempts: record.maxAttempts,
        nextRetryAt: record.nextRetryAt ? new Date(record.nextRetryAt) : null,
        httpStatus: record.httpStatus,
        durationMs: record.durationMs,
        errorDetail: record.errorDetail,
        payloadJson: record.payloadJson ?? undefined,
        attemptedAt: new Date(record.attemptedAt),
      },
    });
    return mapDeliveryRow(row);
  }

  async getDeliveryById(
    workspaceId: string,
    deliveryId: string,
  ): Promise<WebhookDeliveryRecord | null> {
    const row = await this.prisma.stateFlowWebhookDelivery.findFirst({
      where: { deliveryId, workspaceId },
    });
    return row ? mapDeliveryRow(row) : null;
  }

  async listDeliveries(workspaceId: string): Promise<WebhookDeliveryRecord[]> {
    const rows = await this.prisma.stateFlowWebhookDelivery.findMany({
      where: { workspaceId },
      orderBy: { attemptedAt: "desc" },
      take: MAX_DELIVERIES_PER_WORKSPACE,
    });
    return rows.map(mapDeliveryRow);
  }

  async listDueRetryDeliveries(
    nowIso: string,
    limit = 20,
  ): Promise<WebhookDeliveryRecord[]> {
    const rows = await this.prisma.stateFlowWebhookDelivery.findMany({
      where: {
        status: "pending_retry",
        nextRetryAt: { lte: new Date(nowIso) },
      },
      orderBy: { nextRetryAt: "asc" },
      take: limit,
    });
    return rows.map(mapDeliveryRow);
  }

  resetWebhooksSync(): void {
    // Persistent PostgreSQL subscriptions and audit rows are preserved across test/fallback resets.
  }
}

export interface ResilientWebhookRepoOptions {
  prismaClient?: PrismaWebhookClientLike;
  fallbackRepo?: MemoryStateFlowWebhookRepository;
  hasDatabaseConnection?: () => boolean;
  strictMode?: boolean | (() => boolean);
  timeoutMs?: number;
}

/** Fail-open resilient webhook repository with encrypted secrets and bounded DB timeouts. */
export class ResilientStateFlowWebhookRepository
  implements StateFlowWebhookRepository
{
  private readonly primary: PrismaStateFlowWebhookRepository;
  private readonly fallback: MemoryStateFlowWebhookRepository;
  private readonly hasDatabaseConnection: () => boolean;
  private readonly strictMode: boolean | (() => boolean);
  private readonly timeoutMs: number;
  private lastStorageMode: PlatformStorageMode = "memory_fallback";

  constructor(options: ResilientWebhookRepoOptions = {}) {
    this.primary = new PrismaStateFlowWebhookRepository(
      options.prismaClient ??
        (defaultPrisma as unknown as PrismaWebhookClientLike),
    );
    this.fallback =
      options.fallbackRepo ?? new MemoryStateFlowWebhookRepository();
    this.hasDatabaseConnection =
      options.hasDatabaseConnection ??
      (() => Boolean(process.env.DATABASE_URL?.trim()));
    this.strictMode = options.strictMode ?? isStrictDbMode;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_PLATFORM_DB_TIMEOUT_MS;
  }

  getStorageMode(): PlatformStorageMode {
    if (!this.hasDatabaseConnection()) {
      return "memory_fallback";
    }
    return this.lastStorageMode;
  }

  private async run<T>(
    label: string,
    primaryOp: () => Promise<T>,
    fallbackOp: () => Promise<T>,
  ): Promise<T> {
    const result = await withDbFallback({
      label: `stateflow-webhook:${label}`,
      primary: primaryOp,
      fallback: fallbackOp,
      timeoutMs: this.timeoutMs,
      hasDatabaseConnection: this.hasDatabaseConnection,
      strictMode: this.strictMode,
      onFallback: () => {
        this.lastStorageMode = "memory_fallback";
      },
    });
    this.lastStorageMode = result.storageMode;
    return result.value;
  }

  listEndpoints(
    workspaceId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint[]> {
    return this.run(
      "listEndpoints",
      () => this.primary.listEndpoints(workspaceId),
      () => this.fallback.listEndpoints(workspaceId),
    );
  }

  getEndpoint(
    workspaceId: string,
    webhookId: string,
  ): Promise<StoredWorkspaceWebhookEndpoint | null> {
    return this.run(
      "getEndpoint",
      () => this.primary.getEndpoint(workspaceId, webhookId),
      () => this.fallback.getEndpoint(workspaceId, webhookId),
    );
  }

  createEndpoint(
    endpoint: StoredWorkspaceWebhookEndpoint,
  ): Promise<StoredWorkspaceWebhookEndpoint> {
    return this.run(
      "createEndpoint",
      () => this.primary.createEndpoint(endpoint),
      () => this.fallback.createEndpoint(endpoint),
    );
  }

  toggleEndpoint(
    workspaceId: string,
    webhookId: string,
    enabled: boolean,
  ): Promise<StoredWorkspaceWebhookEndpoint | null> {
    return this.run(
      "toggleEndpoint",
      () => this.primary.toggleEndpoint(workspaceId, webhookId, enabled),
      () => this.fallback.toggleEndpoint(workspaceId, webhookId, enabled),
    );
  }

  deleteEndpoint(workspaceId: string, webhookId: string): Promise<boolean> {
    return this.run(
      "deleteEndpoint",
      () => this.primary.deleteEndpoint(workspaceId, webhookId),
      () => this.fallback.deleteEndpoint(workspaceId, webhookId),
    );
  }

  touchEndpointLastDelivery(
    workspaceId: string,
    webhookId: string,
    attemptedAt: string,
  ): Promise<void> {
    return this.run(
      "touchEndpointLastDelivery",
      () =>
        this.primary.touchEndpointLastDelivery(
          workspaceId,
          webhookId,
          attemptedAt,
        ),
      () =>
        this.fallback.touchEndpointLastDelivery(
          workspaceId,
          webhookId,
          attemptedAt,
        ),
    );
  }

  upsertDelivery(
    record: WebhookDeliveryRecord,
  ): Promise<WebhookDeliveryRecord> {
    return this.run(
      "upsertDelivery",
      () => this.primary.upsertDelivery(record),
      () => this.fallback.upsertDelivery(record),
    );
  }

  getDeliveryById(
    workspaceId: string,
    deliveryId: string,
  ): Promise<WebhookDeliveryRecord | null> {
    return this.run(
      "getDeliveryById",
      () => this.primary.getDeliveryById(workspaceId, deliveryId),
      () => this.fallback.getDeliveryById(workspaceId, deliveryId),
    );
  }

  listDeliveries(workspaceId: string): Promise<WebhookDeliveryRecord[]> {
    return this.run(
      "listDeliveries",
      () => this.primary.listDeliveries(workspaceId),
      () => this.fallback.listDeliveries(workspaceId),
    );
  }

  listDueRetryDeliveries(
    nowIso: string,
    limit?: number,
  ): Promise<WebhookDeliveryRecord[]> {
    return this.run(
      "listDueRetryDeliveries",
      () => this.primary.listDueRetryDeliveries(nowIso, limit),
      () => this.fallback.listDueRetryDeliveries(nowIso, limit),
    );
  }

  resetWebhooksSync(workspaceId?: string): void {
    this.fallback.resetWebhooksSync(workspaceId);
  }
}
