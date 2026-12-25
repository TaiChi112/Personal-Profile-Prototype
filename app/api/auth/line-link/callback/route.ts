import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth-session";
import {
  LINE_USER_ID_SCHEMA,
  verifyLineLinkState,
} from "@/lib/line-link-state";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

const LineLinkCallbackBodySchema = z.object({
  lineUserId: LINE_USER_ID_SCHEMA,
  state: z.string().trim().min(16).max(512),
});

/**
 * GET mutations are explicitly rejected to prevent cross-site CSRF account
 * takeover via image/link GET requests.
 */
export async function GET() {
  return NextResponse.json(
    {
      error: "Method Not Allowed. Submit a signed POST request to link a LINE account.",
    },
    {
      status: 405,
      headers: {
        ...NO_STORE_HEADERS,
        Allow: "POST",
      },
    },
  );
}

/**
 * Completes LINE account linking strictly via POST with an authenticated admin
 * session and an unexpired HMAC-SHA256 state token bound to that user and LINE ID.
 */
export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized. Sign in at /admin first." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (session.user.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden. Admin privileges required." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = LineLinkCallbackBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid LINE link payload." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const isValidState = verifyLineLinkState({
    state: parsed.data.state,
    expectedUserId: session.user.id,
    expectedLineUserId: parsed.data.lineUserId,
  });

  if (!isValidState) {
    return NextResponse.json(
      { error: "Invalid or expired LINE link state token." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { lineUserId: parsed.data.lineUserId },
    });

    return NextResponse.json(
      { ok: true, linked: true },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("[line-link/callback] Failed to link LINE account:", error);
    return NextResponse.json(
      { error: "Failed to link account to database." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
