import { canonicalizeJson, sha256Hex } from "./cryptoAudit";

export interface IdempotencyRecord<T> {
  key: string;
  requestHash: string;
  value: T;
  createdAtMs: number;
}

export type IdempotencyLookupResult<T> =
  | { status: "MISS" }
  | { status: "REPLAY"; value: T }
  | { status: "CONFLICT"; existingHash: string; incomingHash: string };

export interface IdempotencyStoreOptions {
  maxEntries?: number;
  ttlMs?: number;
}

/** Bounded in-memory idempotency registry detecting safe replays vs payload mismatches. */
export class IdempotencyStore<T> {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly entries = new Map<string, IdempotencyRecord<T>>();

  constructor(options: IdempotencyStoreOptions = {}) {
    this.maxEntries = options.maxEntries ?? 250;
    this.ttlMs = options.ttlMs ?? 1000 * 60 * 30;
  }

  private evictExpired(nowMs: number): void {
    for (const [key, record] of this.entries.entries()) {
      if (nowMs - record.createdAtMs > this.ttlMs) {
        this.entries.delete(key);
      }
    }
  }

  computeRequestHash(payload: unknown): string {
    return sha256Hex(JSON.stringify(canonicalizeJson(payload)));
  }

  check(
    key: string | undefined | null,
    payload: unknown,
  ): IdempotencyLookupResult<T> {
    const cleanKey = key?.trim();
    if (!cleanKey) return { status: "MISS" };
    const nowMs = Date.now();
    this.evictExpired(nowMs);
    const existing = this.entries.get(cleanKey);
    if (!existing) return { status: "MISS" };

    const incomingHash = this.computeRequestHash(payload);
    if (existing.requestHash !== incomingHash) {
      return {
        status: "CONFLICT",
        existingHash: existing.requestHash,
        incomingHash,
      };
    }
    return { status: "REPLAY", value: existing.value };
  }

  record(key: string | undefined | null, payload: unknown, value: T): void {
    const cleanKey = key?.trim();
    if (!cleanKey) return;
    const nowMs = Date.now();
    this.evictExpired(nowMs);
    if (!this.entries.has(cleanKey) && this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(cleanKey, {
      key: cleanKey,
      requestHash: this.computeRequestHash(payload),
      value,
      createdAtMs: nowMs,
    });
  }

  clear(): void {
    this.entries.clear();
  }
}
