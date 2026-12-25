import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import {
  LINE_USER_ID_SCHEMA,
  createLineLinkState,
} from "@/lib/line-link-state";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

/**
 * Issues a short-lived HMAC-signed state token for linking a LINE account to
 * the currently signed-in admin session. Unauthenticated callers are redirected
 * to the Better Auth owner sign-in page at `/admin`.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsedLineUserId = LINE_USER_ID_SCHEMA.safeParse(
    searchParams.get("lineUserId"),
  );

  if (!parsedLineUserId.success) {
    return NextResponse.json(
      { error: "Missing or invalid lineUserId" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  if (session.user.role !== "admin") {
    return NextResponse.json(
      { error: "Admin privileges required to link a LINE account." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const { state, expiresAt } = createLineLinkState({
      userId: session.user.id,
      lineUserId: parsedLineUserId.data,
    });

    return NextResponse.json(
      {
        ok: true,
        lineUserId: parsedLineUserId.data,
        state,
        expiresAt,
        callbackPath: "/api/auth/line-link/callback",
        method: "POST",
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("[line-link] Failed to sign state token:", error);
    return NextResponse.json(
      { error: "LINE account linking is unavailable due to missing auth secret." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
