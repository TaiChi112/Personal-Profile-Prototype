import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/prisma";

const OWNER_EMAIL = process.env.OWNER_EMAIL;
const isNextBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

const envSecret = (
  process.env.BETTER_AUTH_SECRET ||
  process.env.AUTH_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  ""
).trim();

const resolvedSecret =
  envSecret.length > 0
    ? envSecret
    : isNextBuildPhase
      ? randomBytes(32).toString("hex")
      : process.env.NODE_ENV !== "production"
        ? "local-dev-ephemeral-auth-secret-do-not-use-in-prod"
        : undefined;

export function normalizeOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  const withScheme =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

export function resolveAuthBaseURL(
  env: Record<string, string | undefined> = process.env,
): string {
  return (
    normalizeOrigin(env.BETTER_AUTH_URL) ??
    normalizeOrigin(env.AUTH_URL) ??
    normalizeOrigin(env.NEXTAUTH_URL) ??
    normalizeOrigin(env.VERCEL_PROJECT_PRODUCTION_URL) ??
    normalizeOrigin(env.VERCEL_URL) ??
    "http://localhost:3000"
  );
}

export function resolveTrustedOrigins(
  env: Record<string, string | undefined> = process.env,
  baseURL: string = resolveAuthBaseURL(env),
): string[] {
  const devOrigins =
    env.NODE_ENV !== "production"
      ? ["http://localhost:3000", "http://127.0.0.1:3000"]
      : [];

  return Array.from(
    new Set(
      [
        baseURL,
        normalizeOrigin(env.VERCEL_PROJECT_PRODUCTION_URL),
        normalizeOrigin(env.VERCEL_URL),
        normalizeOrigin(env.VERCEL_BRANCH_URL),
        "https://taichi112.vercel.app",
        "https://taichi112.works",
        "https://www.taichi112.works",
        ...devOrigins,
      ].filter((origin): origin is string => origin !== null),
    ),
  );
}

const resolvedBaseURL = resolveAuthBaseURL(process.env);
const trustedOrigins = resolveTrustedOrigins(process.env, resolvedBaseURL);

export interface SafeAuthUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  role: string;
}

/**
 * Derives fallback auth claims when the DB is unavailable.
 * The owner email is always granted the 'admin' role.
 */
export function getFallbackAuthClaims(
  email: string,
  provider?: string,
): { userId: string; role: string; authProvider: string } {
  if (OWNER_EMAIL && email === OWNER_EMAIL) {
    return { userId: email, role: "admin", authProvider: provider ?? "google" };
  }
  return {
    userId: email,
    role: "viewer",
    authProvider: provider ?? "credentials",
  };
}

/**
 * Safe DB lookup — never throws. Returns null on any error so callers
 * can fail open to guest or fallback claims when Postgres is unreachable.
 */
export async function safeFindUserByEmail(
  email: string,
): Promise<SafeAuthUser | null> {
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        role: true,
      },
    });
    if (!user) return null;
    return user;
  } catch (error) {
    console.warn("[auth] DB lookup failed, using fallback claims:", error);
    return null;
  }
}

export const auth = betterAuth({
  secret: resolvedSecret,
  baseURL: resolvedBaseURL,
  basePath: "/api/auth",
  trustedOrigins,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: false,
  },
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_ID ?? "",
      clientSecret: process.env.GITHUB_SECRET ?? "",
    },
    google: {
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? "",
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "viewer",
        input: false,
      },
      lineUserId: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const isOwner = OWNER_EMAIL && user.email === OWNER_EMAIL;
          const isDevAdmin =
            process.env.NODE_ENV !== "production" &&
            user.email === (process.env.ADMIN_TEST_EMAIL ?? "admin@example.com");

          return {
            data: {
              ...user,
              role: isOwner || isDevAdmin ? "admin" : "viewer",
            },
          };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
