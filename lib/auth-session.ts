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

/**
 * Retrieves the current authenticated session from Better Auth using Next.js request headers.
 * Fails open (returns null) when headers are unavailable or Postgres is unreachable.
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
    console.warn("[auth] Failed to resolve server session, failing open:", error);
    return null;
  }
}
