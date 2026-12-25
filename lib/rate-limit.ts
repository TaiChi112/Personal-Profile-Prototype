export interface RateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

const MAX_STORE_ENTRIES = 10_000;
const buckets = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(nowMs: number): void {
  if (buckets.size < MAX_STORE_ENTRIES) {
    return;
  }

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAtMs <= nowMs) {
      buckets.delete(key);
    }
  }

  // Defensive cap if active keys still exceed MAX_STORE_ENTRIES under IP spray.
  if (buckets.size >= MAX_STORE_ENTRIES) {
    const excess = buckets.size - Math.floor(MAX_STORE_ENTRIES / 2);
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= excess) {
        break;
      }
    }
  }
}

/**
 * Extracts a normalized client IP address from standard reverse-proxy headers.
 */
export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && first.length <= 128) {
      return first;
    }
  }

  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp && cfIp.length <= 128) {
    return cfIp;
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 128) {
    return realIp;
  }

  return "unknown";
}

/**
 * Consumes a single token from a fixed-window in-memory rate limit bucket.
 */
export function consumeRateLimit(options: RateLimitOptions): RateLimitResult {
  const nowMs = options.nowMs ?? Date.now();
  const limit = Math.max(1, Math.floor(options.limit));
  const windowMs = Math.max(1_000, Math.floor(options.windowMs));

  pruneExpiredBuckets(nowMs);

  const existing = buckets.get(options.key);
  if (!existing || existing.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + windowMs;
    buckets.set(options.key, { count: 1, resetAtMs });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetAtMs,
      retryAfterSec: 0,
    };
  }

  if (existing.count >= limit) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((existing.resetAtMs - nowMs) / 1000),
    );
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAtMs: existing.resetAtMs,
      retryAfterSec,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.count),
    resetAtMs: existing.resetAtMs,
    retryAfterSec: 0,
  };
}

/**
 * Formats standard RFC-compatible rate limit headers.
 */
export function buildRateLimitHeaders(
  result: RateLimitResult,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAtMs / 1000)),
  };

  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSec);
  }

  return headers;
}

/**
 * Clears all in-memory rate-limit buckets. Intended for unit tests.
 */
export function resetRateLimitStore(): void {
  buckets.clear();
}
