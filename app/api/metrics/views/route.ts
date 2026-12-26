import { NextResponse } from "next/server";
import { z } from "zod";
import { CURATED_CASE_STUDY_SLUGS } from "@/app/data/content";
import { fetchAllKeystaticData } from "@/app/lib/content-fetcher";
import { getServerSession } from "@/lib/auth-session";
import {
  PUBLIC_VIEW_THRESHOLD,
  computeVisitorHash,
  getRollingWindowKey,
  isBotOrPrefetchRequest,
  listContentViewCounts,
  recordUniqueContentView,
  type ContentKind,
} from "@/lib/metrics/content-views";
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const KIND_SCHEMA = z.enum(["project", "article"]);

const POST_BODY_SCHEMA = z.object({
  kind: KIND_SCHEMA,
  slug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
});

const CURATED_PROJECT_SET = new Set<string>(CURATED_CASE_STUDY_SLUGS);

async function resolveIsOwner(): Promise<boolean> {
  try {
    const session = await getServerSession();
    return session?.user?.role === "admin";
  } catch {
    return false;
  }
}

async function isValidContentSlug(
  kind: ContentKind,
  slug: string,
): Promise<boolean> {
  if (kind === "project") {
    return CURATED_PROJECT_SET.has(slug);
  }

  try {
    const { articlesList } = await fetchAllKeystaticData({ includeBody: false });
    return articlesList.some(
      (article) => article.slug.trim().toLowerCase() === slug,
    );
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawKind = url.searchParams.get("kind");

  let parsedKind: ContentKind | undefined;
  if (rawKind !== null && rawKind !== "") {
    const kindResult = KIND_SCHEMA.safeParse(rawKind);
    if (!kindResult.success) {
      return NextResponse.json(
        { error: "Invalid kind query parameter" },
        { status: 400 },
      );
    }
    parsedKind = kindResult.data;
  }

  const isOwner = await resolveIsOwner();
  const { counts, degraded } = await listContentViewCounts(parsedKind, isOwner);

  const cacheControl = isOwner
    ? "private, no-store"
    : "public, s-maxage=60, stale-while-revalidate=300";

  return NextResponse.json(
    {
      threshold: PUBLIC_VIEW_THRESHOLD,
      isOwner,
      counts,
      ...(degraded ? { degraded: true } : {}),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": cacheControl,
      },
    },
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = POST_BODY_SCHEMA.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid content view payload" },
      { status: 400 },
    );
  }

  const { kind, slug } = parsed.data;

  // 1. Slug allowlist validation prevents arbitrary DB row pollution.
  const validSlug = await isValidContentSlug(kind, slug);
  if (!validSlug) {
    return NextResponse.json(
      { counted: false, reason: "unknown_slug" },
      { status: 404 },
    );
  }

  // 2. Ignore crawlers, headless probes, and prefetch requests.
  if (isBotOrPrefetchRequest(request.headers)) {
    return NextResponse.json(
      { counted: false, reason: "ignored" },
      { status: 200 },
    );
  }

  // 3. Exclude authenticated Owner/Admin sessions from reader metrics.
  const isOwner = await resolveIsOwner();
  if (isOwner) {
    return NextResponse.json(
      { counted: false, reason: "owner" },
      { status: 200 },
    );
  }

  // 4. IP-scoped rate limit.
  const ip = extractClientIp(request.headers);
  const rateLimit = consumeRateLimit({
    key: `metrics:views:${ip}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { counted: false, reason: "rate_limited" },
      {
        status: 429,
        headers: buildRateLimitHeaders(rateLimit),
      },
    );
  }

  // 5. Compute salted monthly HMAC-SHA256 fingerprint (zero raw IP persisted).
  const secret = (
    process.env.VIEW_COUNTER_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    ""
  ).trim();
  if (!secret) {
    return NextResponse.json(
      { counted: false, reason: "unconfigured" },
      { status: 200 },
    );
  }

  const windowKey = getRollingWindowKey();
  const userAgent = (request.headers.get("user-agent") ?? "").trim();
  const visitorHash = computeVisitorHash({
    secret,
    windowKey,
    kind,
    slug,
    ip,
    userAgent,
  });

  // 6. Atomic unique receipt insert + counter increment (fail-open HTTP 200).
  const result = await recordUniqueContentView({
    kind,
    slug,
    visitorHash,
    windowKey,
  });

  return NextResponse.json(result, { status: 200 });
}
