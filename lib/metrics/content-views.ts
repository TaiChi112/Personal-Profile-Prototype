import { createHmac } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const PUBLIC_VIEW_THRESHOLD = 50;

export type ContentKind = "project" | "article";

export interface ContentViewCounterRow {
  readonly kind?: string;
  readonly slug: string;
  readonly uniqueReaders: number;
}

export interface PublicViewCountEntry {
  readonly visible: boolean;
  readonly uniqueReaders: number | null;
}

export interface ListContentViewCountsResult {
  readonly counts: Record<string, PublicViewCountEntry>;
  readonly degraded: boolean;
}

export type RecordUniqueContentViewResult =
  | { readonly counted: true }
  | {
      readonly counted: false;
      readonly reason: "duplicate" | "degraded";
    };

export interface VisitorHashInput {
  readonly secret: string;
  readonly windowKey: string;
  readonly kind: ContentKind;
  readonly slug: string;
  readonly ip: string;
  readonly userAgent: string;
}

export interface ContentViewsDbClient {
  readonly contentViewCounter: {
    findMany: (args: {
      where?: { kind: ContentKind };
      select: { kind: true; slug: true; uniqueReaders: true };
    }) => Promise<
      Array<{ kind: string; slug: string; uniqueReaders: number }>
    >;
    upsert: (args: {
      where: { kind_slug: { kind: string; slug: string } };
      create: { kind: string; slug: string; uniqueReaders: number };
      update: { uniqueReaders: { increment: number } };
    }) => Promise<unknown>;
  };
  readonly contentViewReceipt: {
    create: (args: {
      data: {
        kind: string;
        slug: string;
        visitorHash: string;
        windowKey: string;
      };
    }) => Promise<unknown>;
  };
  readonly $transaction: <T>(
    fn: (tx: Pick<ContentViewsDbClient, "contentViewCounter" | "contentViewReceipt">) => Promise<T>,
  ) => Promise<T>;
}

const BOT_USER_AGENT_PATTERN =
  /(?:bot\b|crawler|spider|slurp|mediapartners|lighthouse|pagespeed|headlesschrome|playwright|puppeteer|bingpreview|facebookexternalhit|whatsapp|semrush|ahrefs|yandex|anthropic-ai|\b(?:curl|wget|python-requests|go-http-client|axios|node-fetch|undici)\b)/i;

/**
 * Detects automated crawlers, headless probes, and browser/router prefetch requests.
 */
export function isBotOrPrefetchRequest(headers: Headers): boolean {
  const nextPrefetch = headers.get("next-router-prefetch");
  if (nextPrefetch && nextPrefetch.trim() !== "" && nextPrefetch !== "0") {
    return true;
  }

  const purpose = (headers.get("purpose") ?? "").toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("prerender")) {
    return true;
  }

  const secPurpose = (headers.get("sec-purpose") ?? "").toLowerCase();
  if (secPurpose.includes("prefetch") || secPurpose.includes("prerender")) {
    return true;
  }

  const xPurpose = (headers.get("x-purpose") ?? "").toLowerCase();
  if (xPurpose.includes("prefetch")) {
    return true;
  }

  const xMoz = (headers.get("x-moz") ?? "").toLowerCase();
  if (xMoz === "prefetch") {
    return true;
  }

  const userAgent = (headers.get("user-agent") ?? "").trim();
  if (!userAgent) {
    return true;
  }

  return BOT_USER_AGENT_PATTERN.test(userAgent);
}

/**
 * Returns the UTC monthly rolling deduplication window key (`YYYY-MM`).
 */
export function getRollingWindowKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Computes a salted monthly HMAC-SHA256 fingerprint without storing raw IP addresses.
 */
export function computeVisitorHash(input: VisitorHashInput): string {
  const payload = [
    input.windowKey,
    input.kind,
    input.slug,
    input.ip,
    input.userAgent,
  ].join("|");
  return createHmac("sha256", input.secret).update(payload).digest("hex");
}

/**
 * Enforces the public display threshold (`>= 50` by default) while allowing
 * authenticated Owners to inspect exact live counts below threshold.
 */
export function formatPublicViewCounts(
  rows: ReadonlyArray<ContentViewCounterRow>,
  isOwner: boolean,
  threshold: number = PUBLIC_VIEW_THRESHOLD,
  options: { readonly includeKindPrefix?: boolean } = {},
): Record<string, PublicViewCountEntry> {
  const result: Record<string, PublicViewCountEntry> = {};

  for (const row of rows) {
    const key =
      options.includeKindPrefix && row.kind
        ? `${row.kind}:${row.slug}`
        : row.slug;
    const visible = row.uniqueReaders >= threshold;

    if (isOwner) {
      result[key] = {
        visible,
        uniqueReaders: row.uniqueReaders,
      };
    } else if (visible) {
      result[key] = {
        visible: true,
        uniqueReaders: row.uniqueReaders,
      };
    } else {
      result[key] = {
        visible: false,
        uniqueReaders: null,
      };
    }
  }

  return result;
}

function isPrismaUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  return "code" in error && (error as { code?: unknown }).code === "P2002";
}

export async function listContentViewCounts(
  kind: ContentKind | undefined,
  isOwner: boolean,
  db: ContentViewsDbClient = prisma as unknown as ContentViewsDbClient,
): Promise<ListContentViewCountsResult> {
  try {
    const rows = await db.contentViewCounter.findMany({
      where: kind ? { kind } : undefined,
      select: { kind: true, slug: true, uniqueReaders: true },
    });

    return {
      counts: formatPublicViewCounts(rows, isOwner, PUBLIC_VIEW_THRESHOLD, {
        includeKindPrefix: !kind,
      }),
      degraded: false,
    };
  } catch (error) {
    console.warn("[metrics/views] Failed to list content view counts:", error);
    return { counts: {}, degraded: true };
  }
}

export async function recordUniqueContentView(
  input: {
    readonly kind: ContentKind;
    readonly slug: string;
    readonly visitorHash: string;
    readonly windowKey: string;
  },
  db: ContentViewsDbClient = prisma as unknown as ContentViewsDbClient,
): Promise<RecordUniqueContentViewResult> {
  try {
    await db.$transaction(async (tx) => {
      await tx.contentViewReceipt.create({
        data: {
          kind: input.kind,
          slug: input.slug,
          visitorHash: input.visitorHash,
          windowKey: input.windowKey,
        },
      });

      await tx.contentViewCounter.upsert({
        where: {
          kind_slug: {
            kind: input.kind,
            slug: input.slug,
          },
        },
        create: {
          kind: input.kind,
          slug: input.slug,
          uniqueReaders: 1,
        },
        update: {
          uniqueReaders: {
            increment: 1,
          },
        },
      });
    });

    return { counted: true };
  } catch (error) {
    if (isPrismaUniqueViolation(error)) {
      return { counted: false, reason: "duplicate" };
    }
    console.warn("[metrics/views] Failed to record content view:", error);
    return { counted: false, reason: "degraded" };
  }
}
