/**
 * Better Auth session guard utilities.
 *
 * These helpers are designed for use inside Next.js Route Handlers and
 * Server Actions. They call `getServerSession()` and return typed
 * discriminated results that allow callers to safely narrow to the
 * authenticated session without additional null-checks.
 */
import type { AppSession } from '@/lib/auth-session';
import { NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth-session';

// ---------------------------------------------------------------------------
// Discriminated union return types — no `any`, fully type-safe
// ---------------------------------------------------------------------------

type AuthenticatedResult = {
  session: AppSession;
  error: null;
};

type UnauthenticatedResult = {
  session: null;
  error: NextResponse;
};

type SessionGuardResult = AuthenticatedResult | UnauthenticatedResult;

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

/**
 * Asserts that a valid session exists.
 *
 * @returns `{ session, error: null }` when authenticated,
 *          or `{ session: null, error: 401 NextResponse }` otherwise.
 */
export async function requireAuthenticatedSession(): Promise<SessionGuardResult> {
  const session = await getServerSession();

  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }),
    };
  }

  return {
    session,
    error: null,
  };
}

/**
 * Asserts that a valid admin session exists.
 *
 * @returns `null` when the caller is an authenticated admin.
 * @returns A `NextResponse` with status 401 or 403 otherwise.
 */
export async function requireAdminSession(): Promise<NextResponse | null> {
  const { session, error } = await requireAuthenticatedSession();

  if (error !== null || !session) { return error; }

  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  return null;
}