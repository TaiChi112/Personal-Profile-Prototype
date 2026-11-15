import type { PlatformStorageMode } from "@/app/lib/platform/resilientRepo";
import { ResilientStateFlowBillingUsageRepository } from "@/app/lib/stateflow/prismaBillingUsageAdapter";
import type { WorkspaceTier } from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";

export const MAX_PROCESSED_EVENT_IDS = 200;
export const MAX_RECEIPTS_PER_WORKSPACE = 25;
export const MAX_LEDGER_ENTRIES_PER_WORKSPACE = 25;

export type BillingEventType =
  | "checkout.session.completed"
  | "invoice.paid"
  | "customer.subscription.updated"
  | "customer.subscription.deleted";

export type BillingVerificationMode = "hmac_verified" | "sandbox_simulation";

export interface BillingReceipt {
  eventId: string;
  eventType: BillingEventType;
  workspaceId: string;
  previousTier: WorkspaceTier;
  appliedTier: WorkspaceTier;
  appliedQuotaPoints: number;
  resetApplied: boolean;
  amountUsdCents?: number;
  currency: string;
  invoiceRef?: string;
  verificationMode: BillingVerificationMode;
  processedAt: string;
}

export type MeteredOperationType =
  | "WORKFLOW_SAVE"
  | "AI_INTENT"
  | "COMPLIANCE_EXPORT"
  | "REVIEW_CREATE"
  | "MCP_TOOL";

export interface UsageLedgerEntry {
  id: string;
  workspaceId: string;
  operation: MeteredOperationType;
  costPoints: number;
  detail: string;
  remainingPoints: number;
  recordedAt: string;
}

export interface StateFlowBillingUsageRepository {
  getStorageMode(): PlatformStorageMode;
  findBillingEventByEventId(eventId: string): Promise<BillingReceipt | null>;
  recordBillingReceipt(receipt: BillingReceipt): Promise<BillingReceipt>;
  listBillingReceipts(workspaceId: string): Promise<BillingReceipt[]>;
  appendUsageLedgerEntry(entry: UsageLedgerEntry): Promise<UsageLedgerEntry>;
  listUsageLedgerEntries(workspaceId: string): Promise<UsageLedgerEntry[]>;
  resetBillingSync(workspaceId?: string): void;
  resetUsageSync(workspaceId?: string): void;
}

/** Deterministic in-memory billing & usage ledger store used as test and fallback backend. */
export class MemoryStateFlowBillingUsageRepository
  implements StateFlowBillingUsageRepository
{
  private processedEventsById = new Map<string, BillingReceipt>();
  private receiptsByWorkspace = new Map<string, BillingReceipt[]>();
  private ledgerByWorkspace = new Map<string, UsageLedgerEntry[]>();

  getStorageMode(): PlatformStorageMode {
    return "memory_fallback";
  }

  async findBillingEventByEventId(
    eventId: string,
  ): Promise<BillingReceipt | null> {
    const existing = this.processedEventsById.get(eventId);
    return existing ? { ...existing } : null;
  }

  async recordBillingReceipt(receipt: BillingReceipt): Promise<BillingReceipt> {
    if (this.processedEventsById.size >= MAX_PROCESSED_EVENT_IDS) {
      const oldestKey = this.processedEventsById.keys().next().value;
      if (oldestKey) {
        this.processedEventsById.delete(oldestKey);
      }
    }
    const copy = { ...receipt };
    this.processedEventsById.set(copy.eventId, copy);

    const prev = this.receiptsByWorkspace.get(copy.workspaceId) ?? [];
    const deduped = prev.filter((item) => item.eventId !== copy.eventId);
    const next = [copy, ...deduped].slice(0, MAX_RECEIPTS_PER_WORKSPACE);
    this.receiptsByWorkspace.set(copy.workspaceId, next);
    return { ...copy };
  }

  async listBillingReceipts(workspaceId: string): Promise<BillingReceipt[]> {
    return (this.receiptsByWorkspace.get(workspaceId) ?? []).map((item) => ({
      ...item,
    }));
  }

  async appendUsageLedgerEntry(
    entry: UsageLedgerEntry,
  ): Promise<UsageLedgerEntry> {
    const copy = { ...entry };
    const prev = this.ledgerByWorkspace.get(copy.workspaceId) ?? [];
    const next = [copy, ...prev].slice(0, MAX_LEDGER_ENTRIES_PER_WORKSPACE);
    this.ledgerByWorkspace.set(copy.workspaceId, next);
    return { ...copy };
  }

  async listUsageLedgerEntries(
    workspaceId: string,
  ): Promise<UsageLedgerEntry[]> {
    return (this.ledgerByWorkspace.get(workspaceId) ?? []).map((item) => ({
      ...item,
    }));
  }

  resetBillingSync(workspaceId?: string): void {
    if (!workspaceId) {
      this.processedEventsById.clear();
      this.receiptsByWorkspace.clear();
      return;
    }
    this.receiptsByWorkspace.delete(workspaceId);
    for (const [eventId, receipt] of this.processedEventsById.entries()) {
      if (receipt.workspaceId === workspaceId) {
        this.processedEventsById.delete(eventId);
      }
    }
  }

  resetUsageSync(workspaceId?: string): void {
    if (!workspaceId) {
      this.ledgerByWorkspace.clear();
      return;
    }
    this.ledgerByWorkspace.delete(workspaceId);
  }
}

declare global {
  var __stateflowBillingUsageRepo: StateFlowBillingUsageRepository | undefined;
}

export function getStateFlowBillingUsageRepository(): StateFlowBillingUsageRepository {
  if (!globalThis.__stateflowBillingUsageRepo) {
    globalThis.__stateflowBillingUsageRepo =
      new ResilientStateFlowBillingUsageRepository();
  }
  return globalThis.__stateflowBillingUsageRepo;
}

export function setStateFlowBillingUsageRepository(
  repo: StateFlowBillingUsageRepository | null,
): void {
  globalThis.__stateflowBillingUsageRepo = repo ?? undefined;
}
