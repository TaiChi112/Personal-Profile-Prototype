import { describe, expect, it } from "bun:test";
import {
  PUBLIC_VIEW_THRESHOLD,
  computeVisitorHash,
  formatPublicViewCounts,
  getRollingWindowKey,
  isBotOrPrefetchRequest,
  listContentViewCounts,
  recordUniqueContentView,
  type ContentViewsDbClient,
} from "../../lib/metrics/content-views";
import { GET, POST } from "../../app/api/metrics/views/route";

function createMockDb(options: {
  rows?: Array<{ kind: string; slug: string; uniqueReaders: number }>;
  findManyError?: Error;
  receiptCreateError?: unknown;
  upsertSpy?: () => void;
}): ContentViewsDbClient {
  const tx = {
    contentViewCounter: {
      findMany: async () => options.rows ?? [],
      upsert: async () => {
        options.upsertSpy?.();
        return {};
      },
    },
    contentViewReceipt: {
      create: async () => {
        if (options.receiptCreateError) {
          throw options.receiptCreateError;
        }
        return {};
      },
    },
  };

  return {
    contentViewCounter: {
      findMany: async () => {
        if (options.findManyError) {
          throw options.findManyError;
        }
        return options.rows ?? [];
      },
      upsert: tx.contentViewCounter.upsert,
    },
    contentViewReceipt: tx.contentViewReceipt,
    $transaction: async (fn) => fn(tx),
  };
}

describe("lib/metrics/content-views pure helpers", () => {
  it("filters bots, headless crawlers, empty UAs, and prefetch requests", () => {
    expect(
      isBotOrPrefetchRequest(
        new Headers({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
      ),
    ).toBe(true);
    expect(
      isBotOrPrefetchRequest(new Headers({ "user-agent": "curl/8.7.1" })),
    ).toBe(true);
    expect(isBotOrPrefetchRequest(new Headers())).toBe(true);
    expect(
      isBotOrPrefetchRequest(
        new Headers({
          "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
          "next-router-prefetch": "1",
        }),
      ),
    ).toBe(true);
    expect(
      isBotOrPrefetchRequest(
        new Headers({
          "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
          "sec-purpose": "prefetch",
        }),
      ),
    ).toBe(true);
    expect(
      isBotOrPrefetchRequest(
        new Headers({
          "user-agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
        }),
      ),
    ).toBe(false);
  });

  it("computes UTC YYYY-MM rolling window key and salted HMAC-SHA256 visitor hash", () => {
    expect(getRollingWindowKey(new Date("2026-03-01T00:00:00.000Z"))).toBe(
      "2026-03",
    );

    const hashA = computeVisitorHash({
      secret: "test-secret",
      windowKey: "2026-12",
      kind: "project",
      slug: "stateflow-ai",
      ip: "203.0.113.42",
      userAgent: "Mozilla/5.0",
    });
    const hashB = computeVisitorHash({
      secret: "test-secret",
      windowKey: "2027-01",
      kind: "project",
      slug: "stateflow-ai",
      ip: "203.0.113.42",
      userAgent: "Mozilla/5.0",
    });

    expect(hashA).toHaveLength(64);
    expect(hashA).not.toBe(hashB);
    expect(hashA).not.toContain("203.0.113.42");
  });

  it("enforces >= 50 public visibility threshold while exposing exact counts to Owner", () => {
    expect(PUBLIC_VIEW_THRESHOLD).toBe(50);

    const rows = [
      { kind: "project", slug: "stateflow-ai", uniqueReaders: 49 },
      { kind: "project", slug: "pr-gatekeeper-saas", uniqueReaders: 50 },
      { kind: "project", slug: "personal-data-center", uniqueReaders: 120 },
    ];

    const publicFormatted = formatPublicViewCounts(rows, false);
    expect(publicFormatted["stateflow-ai"]).toEqual({
      visible: false,
      uniqueReaders: null,
    });
    expect(publicFormatted["pr-gatekeeper-saas"]).toEqual({
      visible: true,
      uniqueReaders: 50,
    });
    expect(publicFormatted["personal-data-center"]).toEqual({
      visible: true,
      uniqueReaders: 120,
    });

    const ownerFormatted = formatPublicViewCounts(rows, true);
    expect(ownerFormatted["stateflow-ai"]).toEqual({
      visible: false,
      uniqueReaders: 49,
    });
    expect(ownerFormatted["pr-gatekeeper-saas"]).toEqual({
      visible: true,
      uniqueReaders: 50,
    });
  });
});

describe("lib/metrics/content-views repository seams", () => {
  it("records first unique view and ignores duplicate P2002 without incrementing counter", async () => {
    let upsertCalls = 0;
    const okDb = createMockDb({
      upsertSpy: () => {
        upsertCalls += 1;
      },
    });

    const first = await recordUniqueContentView(
      {
        kind: "project",
        slug: "stateflow-ai",
        visitorHash: "abc123",
        windowKey: "2026-12",
      },
      okDb,
    );
    expect(first).toEqual({ counted: true });
    expect(upsertCalls).toBe(1);

    let dupUpsertCalls = 0;
    const dupDb = createMockDb({
      receiptCreateError: { code: "P2002" },
      upsertSpy: () => {
        dupUpsertCalls += 1;
      },
    });
    const duplicate = await recordUniqueContentView(
      {
        kind: "project",
        slug: "stateflow-ai",
        visitorHash: "abc123",
        windowKey: "2026-12",
      },
      dupDb,
    );
    expect(duplicate).toEqual({ counted: false, reason: "duplicate" });
    expect(dupUpsertCalls).toBe(0);
  });

  it("fails open on DB unavailability for both list and record", async () => {
    const downDb = createMockDb({
      findManyError: new Error("ECONNREFUSED"),
      receiptCreateError: new Error("ECONNREFUSED"),
    });

    const listed = await listContentViewCounts("project", false, downDb);
    expect(listed).toEqual({ counts: {}, degraded: true });

    const recorded = await recordUniqueContentView(
      {
        kind: "project",
        slug: "stateflow-ai",
        visitorHash: "abc123",
        windowKey: "2026-12",
      },
      downDb,
    );
    expect(recorded).toEqual({ counted: false, reason: "degraded" });
  });
});

describe("API route /api/metrics/views validation & guardrails", () => {
  it("rejects invalid kind query params on GET", async () => {
    const res = await GET(
      new Request("http://localhost:3129/api/metrics/views?kind=invalid"),
    );
    expect(res.status).toBe(400);
  });

  it("rejects invalid payload and unknown slugs on POST, and ignores bots/prefetch", async () => {
    const badRes = await POST(
      new Request("http://localhost:3129/api/metrics/views", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "project", slug: "INVALID SLUG!" }),
      }),
    );
    expect(badRes.status).toBe(400);

    const unknownSlugRes = await POST(
      new Request("http://localhost:3129/api/metrics/views", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "Mozilla/5.0 Chrome/126.0.0.0",
        },
        body: JSON.stringify({ kind: "project", slug: "unknown-project-slug" }),
      }),
    );
    expect(unknownSlugRes.status).toBe(404);

    const botRes = await POST(
      new Request("http://localhost:3129/api/metrics/views", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "Googlebot/2.1",
        },
        body: JSON.stringify({ kind: "project", slug: "stateflow-ai" }),
      }),
    );
    expect(botRes.status).toBe(200);
    expect(await botRes.json()).toEqual({ counted: false, reason: "ignored" });

    const prefetchRes = await POST(
      new Request("http://localhost:3129/api/metrics/views", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "Mozilla/5.0 Chrome/126.0.0.0",
          "next-router-prefetch": "1",
        },
        body: JSON.stringify({ kind: "project", slug: "stateflow-ai" }),
      }),
    );
    expect(prefetchRes.status).toBe(200);
    expect(await prefetchRes.json()).toEqual({
      counted: false,
      reason: "ignored",
    });
  });
});
