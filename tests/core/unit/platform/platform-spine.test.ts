import { describe, expect, it } from "bun:test";
import { z } from "zod";
import {
  buildPlatformHeaders,
  buildProblemResponse,
  canonicalizeJson,
  computeChainedPayloadHash,
  GENESIS_AUDIT_HASH,
  IdempotencyStore,
  parseJsonWithSchema,
  resolveTenantContext,
  sha256Hex,
  withDbFallback,
  withTimeoutGuard,
} from "@/app/lib/platform";

describe("DDIA Platform Spine", () => {
  it("builds RFC 7807 problem+json responses and standard headers", async () => {
    const headers = buildPlatformHeaders({
      storageMode: "memory_fallback",
      idempotentReplay: true,
    });
    expect(headers["X-Platform-Storage"]).toBe("memory_fallback");
    expect(headers["X-Idempotent-Replay"]).toBe("true");

    const res = buildProblemResponse({
      type: "https://platform.local/errors/validation",
      title: "Bad Input",
      status: 422,
      detail: "Missing field",
      instance: "/api/demo",
    });
    expect(res.status).toBe(422);
    expect(res.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    const body = (await res.json()) as { title: string; status: number };
    expect(body.title).toBe("Bad Input");
  });

  it("validates request JSON with parseJsonWithSchema and returns 400 on malformed JSON or Zod error", async () => {
    const Schema = z.object({ name: z.string().min(2) });
    const badJsonReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: "{not-json",
    });
    const r1 = await parseJsonWithSchema(badJsonReq, Schema, {
      instance: "/api/test",
    });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.response.status).toBe(400);

    const invalidReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ name: "a" }),
    });
    const r2 = await parseJsonWithSchema(invalidReq, Schema, {
      instance: "/api/test",
    });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.response.status).toBe(400);

    const validReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ name: "alpha" }),
    });
    const r3 = await parseJsonWithSchema(validReq, Schema, {
      instance: "/api/test",
    });
    expect(r3.ok).toBe(true);
    if (r3.ok) expect(r3.data.name).toBe("alpha");
  });

  it("enforces IdempotencyStore replay vs conflict detection", () => {
    const store = new IdempotencyStore<{ id: string }>({ maxEntries: 10 });
    expect(store.check("k1", { a: 1 }).status).toBe("MISS");

    store.record("k1", { a: 1, b: 2 }, { id: "rec-1" });
    // Canonicalized key ordering matches replay
    const replay = store.check("k1", { b: 2, a: 1 });
    expect(replay.status).toBe("REPLAY");
    if (replay.status === "REPLAY") {
      expect(replay.value.id).toBe("rec-1");
    }

    const conflict = store.check("k1", { a: 99, b: 2 });
    expect(conflict.status).toBe("CONFLICT");
  });

  it("fails open cleanly in withDbFallback and enforces withTimeoutGuard", async () => {
    await expect(
      withTimeoutGuard(new Promise(() => {}), 20, "slow-op"),
    ).rejects.toThrow("timed out after 20ms");

    const fallbackRes = await withDbFallback({
      label: "read-demo",
      hasDatabaseConnection: () => true,
      timeoutMs: 25,
      primary: () => new Promise<string>(() => {}),
      fallback: () => "memory-item",
    });
    expect(fallbackRes.storageMode).toBe("memory_fallback");
    expect(fallbackRes.degraded).toBe(true);
    expect(fallbackRes.value).toBe("memory-item");

    const primaryRes = await withDbFallback({
      label: "read-ok",
      hasDatabaseConnection: () => true,
      primary: async () => "db-item",
      fallback: () => "memory-item",
    });
    expect(primaryRes.storageMode).toBe("prisma_postgres");
    expect(primaryRes.degraded).toBe(false);
    expect(primaryRes.value).toBe("db-item");
  });

  it("computes prototype-safe canonical JSON and deterministic SHA-256 hash chains", () => {
    const polluted = JSON.parse('{"b":2,"__proto__":{"polluted":true},"a":1}');
    const canonical = canonicalizeJson(polluted) as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(canonical)).toEqual(["__proto__", "a", "b"]);

    const h1 = sha256Hex("hello-platform");
    const h2 = computeChainedPayloadHash(
      { id: "ev-1", action: "APPROVE" },
      GENESIS_AUDIT_HASH,
    );
    expect(h1).toHaveLength(64);
    expect(h2).toHaveLength(64);
    expect(h2).toBe(
      computeChainedPayloadHash(
        { action: "APPROVE", id: "ev-1" },
        GENESIS_AUDIT_HASH,
      ),
    );
  });

  it("resolves TenantContext from headers with safe defaults", () => {
    const ctx = resolveTenantContext({
      "x-workspace-id": "ws-enterprise",
      "x-actor-id": "usr-42",
      "x-actor-role": "AUDITOR",
    });
    expect(ctx.workspaceId).toBe("ws-enterprise");
    expect(ctx.actorId).toBe("usr-42");
    expect(ctx.actorRole).toBe("AUDITOR");
    expect(ctx.schemaVersion).toBe("1.0");
  });
});
