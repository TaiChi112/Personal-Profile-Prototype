import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export interface AppSessionUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  role: string;
  authProvider: string;
}

export interface AppSession {
  user: AppSessionUser;
  expires: string;
}

const NEXT_DYNAMIC_DIGESTS = new Set([
  "DYNAMIC_SERVER_USAGE",
  "NEXT_PRERENDER_INTERRUPTED",
  "HANGING_PROMISE_REJECTION",
  "BAILOUT_TO_CLIENT_SIDE_RENDERING",
]);

/**
 * Returns true when an error is a Next.js dynamic rendering or control-flow signal
 * that must be rethrown instead of swallowed by fail-open catch blocks.
 */
export function isNextDynamicUsageError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("digest" in error && typeof error.digest === "string") {
    const digest = error.digest;
    if (
      NEXT_DYNAMIC_DIGESTS.has(digest) ||
      digest.startsWith("NEXT_REDIRECT") ||
      digest.startsWith("NEXT_HTTP_ERROR_FALLBACK")
    ) {
      return true;
    }
  }

  if (error instanceof Error && "cause" in error) {
    return isNextDynamicUsageError(error.cause);
  }

  return false;
}

/**
 * Retrieves the current authenticated session from Better Auth using Next.js request headers.
 * Fails open (returns null) when Postgres is unreachable, while rethrowing Next.js
 * dynamic usage signals so routes opt into dynamic rendering properly.
 */
export async function getServerSession(): Promise<AppSession | null> {
  try {
    const requestHeaders = await headers();
    const session = await auth.api.getSession({
      headers: requestHeaders,
    });

    if (!session?.user) {
      return null;
    }

    const ownerEmail = process.env.OWNER_EMAIL;
    const rawUser = session.user as {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      role?: string | null;
    };

    const isOwner = Boolean(ownerEmail && rawUser.email === ownerEmail);
    const resolvedRole = isOwner ? "admin" : (rawUser.role ?? "viewer");

    const expiresAt = session.session?.expiresAt;
    const expires =
      expiresAt instanceof Date
        ? expiresAt.toISOString()
        : typeof expiresAt === "string"
          ? expiresAt
          : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    return {
      user: {
        id: rawUser.id,
        email: rawUser.email,
        name: rawUser.name ?? null,
        image: rawUser.image ?? null,
        role: resolvedRole,
        authProvider: "better-auth",
      },
      expires,
    };
  } catch (error) {
    if (isNextDynamicUsageError(error)) {
      throw error;
    }
    console.warn("[auth] Failed to resolve server session, failing open:", error);
    return null;
  }
}
