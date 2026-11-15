import {
  DEFAULT_PLATFORM_DB_TIMEOUT_MS,
  isStrictDbMode,
  type PlatformStorageMode,
  withDbFallback,
} from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";
import {
  type BillingEventType,
  type BillingReceipt,
  type BillingVerificationMode,
  MAX_LEDGER_ENTRIES_PER_WORKSPACE,
  MAX_RECEIPTS_PER_WORKSPACE,
  MemoryStateFlowBillingUsageRepository,
  type MeteredOperationType,
  type StateFlowBillingUsageRepository,
  type UsageLedgerEntry,
} from "@/app/lib/stateflow/billingUsageRepository";
import type { WorkspaceTier } from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export interface PrismaBillingEventRow {
  id: string;
  eventId: string;
  eventType: string;
  workspaceId: string;
  previousTier: string;
  appliedTier: string;
  appliedQuotaPoints: number;
  resetApplied: boolean;
  amountUsdCents: number | null;
  currency: string;
  invoiceRef: string | null;
  verificationMode: string;
  processedAt: Date | string;
}

export interface PrismaUsageLedgerRow {
  id: string;
  workspaceId: string;
  operation: string;
  costPoints: number;
  detail: string;
  remainingPoints: number;
  recordedAt: Date | string;
}

export interface PrismaBillingUsageClientLike {
  stateFlowBillingEvent: {
    findUnique(args: unknown): Promise<PrismaBillingEventRow | null>;
    findMany(args: unknown): Promise<PrismaBillingEventRow[]>;
    upsert(args: unknown): Promise<PrismaBillingEventRow>;
  };
  stateFlowUsageLedgerEntry: {
    create(args: unknown): Promise<PrismaUsageLedgerRow>;
    findMany(args: unknown): Promise<PrismaUsageLedgerRow[]>;
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapBillingRow(row: PrismaBillingEventRow): BillingReceipt {
  return {
    eventId: row.eventId,
    eventType: row.eventType as BillingEventType,
    workspaceId: row.workspaceId,
    previousTier: row.previousTier as WorkspaceTier,
    appliedTier: row.appliedTier as WorkspaceTier,
    appliedQuotaPoints: row.appliedQuotaPoints,
    resetApplied: row.resetApplied,
    ...(row.amountUsdCents !== null
      ? { amountUsdCents: row.amountUsdCents }
      : {}),
    currency: row.currency,
    ...(row.invoiceRef !== null ? { invoiceRef: row.invoiceRef } : {}),
    verificationMode: row.verificationMode as BillingVerificationMode,
    processedAt: toIso(row.processedAt),
  };
}

function mapUsageRow(row: PrismaUsageLedgerRow): UsageLedgerEntry {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    operation: row.operation as MeteredOperationType,
    costPoints: row.costPoints,
    detail: row.detail,
    remainingPoints: row.remainingPoints,
    recordedAt: toIso(row.recordedAt),
  };
}

/** Prisma-backed repository for billing idempotency events and workspace usage ledger entries. */
export class PrismaStateFlowBillingUsageRepository
  implements StateFlowBillingUsageRepository
{
  constructor(private readonly prisma: PrismaBillingUsageClientLike) {}

  getStorageMode(): PlatformStorageMode {
    return "prisma_postgres";
  }

  async findBillingEventByEventId(
    eventId: string,
  ): Promise<BillingReceipt | null> {
    const row = await this.prisma.stateFlowBillingEvent.findUnique({
      where: { eventId },
    });
    return row ? mapBillingRow(row) : null;
  }

  async recordBillingReceipt(receipt: BillingReceipt): Promise<BillingReceipt> {
    const row = await this.prisma.stateFlowBillingEvent.upsert({
      where: { eventId: receipt.eventId },
      update: {},
      create: {
        eventId: receipt.eventId,
        eventType: receipt.eventType,
        workspaceId: receipt.workspaceId,
        previousTier: receipt.previousTier,
        appliedTier: receipt.appliedTier,
        appliedQuotaPoints: receipt.appliedQuotaPoints,
        resetApplied: receipt.resetApplied,
        amountUsdCents: receipt.amountUsdCents ?? null,
        currency: receipt.currency,
        invoiceRef: receipt.invoiceRef ?? null,
        verificationMode: receipt.verificationMode,
        processedAt: new Date(receipt.processedAt),
      },
    });
    return mapBillingRow(row);
  }

  async listBillingReceipts(workspaceId: string): Promise<BillingReceipt[]> {
    const rows = await this.prisma.stateFlowBillingEvent.findMany({
      where: { workspaceId },
      orderBy: { processedAt: "desc" },
      take: MAX_RECEIPTS_PER_WORKSPACE,
    });
    return rows.map(mapBillingRow);
  }

  async appendUsageLedgerEntry(
    entry: UsageLedgerEntry,
  ): Promise<UsageLedgerEntry> {
    const row = await this.prisma.stateFlowUsageLedgerEntry.create({
      data: {
        id: entry.id,
        workspaceId: entry.workspaceId,
        operation: entry.operation,
        costPoints: entry.costPoints,
        detail: entry.detail,
        remainingPoints: entry.remainingPoints,
        recordedAt: new Date(entry.recordedAt),
      },
    });
    return mapUsageRow(row);
  }

  async listUsageLedgerEntries(
    workspaceId: string,
  ): Promise<UsageLedgerEntry[]> {
    const rows = await this.prisma.stateFlowUsageLedgerEntry.findMany({
      where: { workspaceId },
      orderBy: { recordedAt: "desc" },
      take: MAX_LEDGER_ENTRIES_PER_WORKSPACE,
    });
    return rows.map(mapUsageRow);
  }

  resetBillingSync(): void {
    // Persistent PostgreSQL ledger is never destructively truncated by in-memory reset calls.
  }

  resetUsageSync(): void {
    // Persistent PostgreSQL ledger is never destructively truncated by in-memory reset calls.
  }
}

export interface ResilientBillingUsageOptions {
  prismaClient?: PrismaBillingUsageClientLike;
  fallbackRepo?: MemoryStateFlowBillingUsageRepository;
  hasDatabaseConnection?: () => boolean;
  strictMode?: boolean | (() => boolean);
  timeoutMs?: number;
}

/** Fail-open resilient billing and usage ledger repository with bounded PostgreSQL timeouts. */
export class ResilientStateFlowBillingUsageRepository
  implements StateFlowBillingUsageRepository
{
  private readonly primary: PrismaStateFlowBillingUsageRepository;
  private readonly fallback: MemoryStateFlowBillingUsageRepository;
  private readonly hasDatabaseConnection: () => boolean;
  private readonly strictMode: boolean | (() => boolean);
  private readonly timeoutMs: number;
  private lastStorageMode: PlatformStorageMode = "memory_fallback";

  constructor(options: ResilientBillingUsageOptions = {}) {
    this.primary = new PrismaStateFlowBillingUsageRepository(
      options.prismaClient ??
        (defaultPrisma as unknown as PrismaBillingUsageClientLike),
    );
    this.fallback =
      options.fallbackRepo ?? new MemoryStateFlowBillingUsageRepository();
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
      label: `stateflow-billing-usage:${label}`,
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

  findBillingEventByEventId(eventId: string): Promise<BillingReceipt | null> {
    return this.run(
      "findBillingEventByEventId",
      () => this.primary.findBillingEventByEventId(eventId),
      () => this.fallback.findBillingEventByEventId(eventId),
    );
  }

  recordBillingReceipt(receipt: BillingReceipt): Promise<BillingReceipt> {
    return this.run(
      "recordBillingReceipt",
      () => this.primary.recordBillingReceipt(receipt),
      () => this.fallback.recordBillingReceipt(receipt),
    );
  }

  listBillingReceipts(workspaceId: string): Promise<BillingReceipt[]> {
    return this.run(
      "listBillingReceipts",
      () => this.primary.listBillingReceipts(workspaceId),
      () => this.fallback.listBillingReceipts(workspaceId),
    );
  }

  appendUsageLedgerEntry(entry: UsageLedgerEntry): Promise<UsageLedgerEntry> {
    return this.run(
      "appendUsageLedgerEntry",
      () => this.primary.appendUsageLedgerEntry(entry),
      () => this.fallback.appendUsageLedgerEntry(entry),
    );
  }

  listUsageLedgerEntries(workspaceId: string): Promise<UsageLedgerEntry[]> {
    return this.run(
      "listUsageLedgerEntries",
      () => this.primary.listUsageLedgerEntries(workspaceId),
      () => this.fallback.listUsageLedgerEntries(workspaceId),
    );
  }

  resetBillingSync(workspaceId?: string): void {
    this.fallback.resetBillingSync(workspaceId);
  }

  resetUsageSync(workspaceId?: string): void {
    this.fallback.resetUsageSync(workspaceId);
  }
}
