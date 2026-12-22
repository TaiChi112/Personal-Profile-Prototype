"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function AdminSignInButton() {
  const [isLoading, setIsLoading] = useState(false);

  const handleSignIn = async () => {
    setIsLoading(true);
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/admin",
      });
    } catch {
      setIsLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleSignIn()}
      disabled={isLoading}
      className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
    >
      {isLoading ? "Redirecting to Google..." : "Sign in with Google"}
    </button>
  );
}

export function AdminSignOutButton() {
  const [isLoading, setIsLoading] = useState(false);

  const handleSignOut = async () => {
    setIsLoading(true);
    try {
      await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            window.location.href = "/";
          },
        },
      });
    } catch {
      setIsLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleSignOut()}
      disabled={isLoading}
      className="px-4 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer"
    >
      {isLoading ? "Signing out..." : "Sign Out"}
    </button>
  );
}
