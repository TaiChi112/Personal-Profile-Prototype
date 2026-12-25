import { NextResponse } from "next/server";
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";
import {
  getVaultCookieName,
  signUnlockToken,
  verifyPasscode,
} from "@/lib/vault/crypto";
import { getVaultItemBySlug } from "@/lib/vault/repository";
import { UnlockVaultSchema } from "@/lib/vault/schema";

const VAULT_UNLOCK_RATE_LIMIT = 5;
const VAULT_UNLOCK_WINDOW_MS = 60_000;

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const clientIp = extractClientIp(request.headers);
  const rate = consumeRateLimit({
    key: `vault-unlock:${slug}:${clientIp}`,
    limit: VAULT_UNLOCK_RATE_LIMIT,
    windowMs: VAULT_UNLOCK_WINDOW_MS,
  });
  const rateHeaders = buildRateLimitHeaders(rate);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many unlock attempts. Please try again later." },
      { status: 429, headers: rateHeaders },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400, headers: rateHeaders },
    );
  }

  const parsed = UnlockVaultSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Passcode is required" },
      { status: 400, headers: rateHeaders },
    );
  }

  try {
    const item = await getVaultItemBySlug(slug);
    if (!item || item.visibility !== "PROTECTED" || !item.passcodeHash) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: rateHeaders },
      );
    }

    if (!verifyPasscode(parsed.data.passcode, item.passcodeHash)) {
      return NextResponse.json(
        { error: "Invalid passcode" },
        { status: 401, headers: rateHeaders },
      );
    }

    const token = signUnlockToken(slug, item.passcodeHash);
    const response = NextResponse.json({ unlocked: true }, { headers: rateHeaders });
    response.cookies.set(getVaultCookieName(slug), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: `/vault/${slug}`,
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (error) {
    console.error("[vault/unlock] POST failed:", error);
    return NextResponse.json(
      { error: "Unable to verify passcode" },
      { status: 500, headers: rateHeaders },
    );
  }
}
