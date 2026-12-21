import type { AppSession } from "@/lib/auth-session";

/**
 * A fallback session getter when Redis is unavailable.
 */
export async function getFallbackSession(): Promise<AppSession | null> {
  return {
    user: {
      id: "fallback-user",
      name: "Fallback User",
      email: "fallback@example.com",
      image: null,
      role: "viewer",
      authProvider: "fallback",
    },
    expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  };
}
