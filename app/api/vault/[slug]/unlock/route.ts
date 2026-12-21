import { NextResponse } from "next/server";
import { getVaultCookieName, signUnlockToken, verifyPasscode } from "@/lib/vault/crypto";
import { getVaultItemBySlug } from "@/lib/vault/repository";
import { UnlockVaultSchema } from "@/lib/vault/schema";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const { slug } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = UnlockVaultSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Passcode is required" }, { status: 400 });
  }

  try {
    const item = await getVaultItemBySlug(slug);
    if (!item || item.visibility !== "PROTECTED" || !item.passcodeHash) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!verifyPasscode(parsed.data.passcode, item.passcodeHash)) {
      return NextResponse.json({ error: "Invalid passcode" }, { status: 401 });
    }

    const token = signUnlockToken(slug, item.passcodeHash);
    const response = NextResponse.json({ unlocked: true });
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
    return NextResponse.json({ error: "Unable to verify passcode" }, { status: 500 });
  }
}
