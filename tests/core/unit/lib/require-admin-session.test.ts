import { expect, test, describe, mock, beforeEach } from 'bun:test';

// Create mock function for auth
type MockSessionResult = { user?: { name: string; role: string }; expires: string } | null;
const mockAuth = mock((): Promise<MockSessionResult> => Promise.resolve(null));

// Mock the Better Auth session helper module
mock.module('@/lib/auth-session', () => ({
  getServerSession: mockAuth
}));

import { requireAuthenticatedSession, requireAdminSession } from '../../../../app/lib/require-admin-session';

describe('Session Guards', () => {
  beforeEach(() => {
    mockAuth.mockReset();
  });

  describe('requireAuthenticatedSession', () => {
    test('returns 401 when no session exists', async () => {
      mockAuth.mockResolvedValueOnce(null);
      
      const result = await requireAuthenticatedSession();
      
      expect(result.session).toBeNull();
      expect(result.error).toBeDefined();
      expect(result.error?.status).toBe(401);
    });

    test('returns 401 when session has no user', async () => {
      mockAuth.mockResolvedValueOnce({ expires: '2099-01-01' }); // no user
      
      const result = await requireAuthenticatedSession();
      
      expect(result.session).toBeNull();
      expect(result.error).toBeDefined();
      expect(result.error?.status).toBe(401);
    });

    test('returns session when authenticated', async () => {
      const validSession = { user: { name: 'Test', role: 'user' }, expires: '2099-01-01' };
      mockAuth.mockResolvedValueOnce(validSession);
      
      const result = await requireAuthenticatedSession();
      
      expect(result.error).toBeNull();
      expect(result.session as unknown).toEqual(validSession);
    });
  });

  describe('requireAdminSession', () => {
    test('returns 401 response if unauthenticated', async () => {
      mockAuth.mockResolvedValueOnce(null);
      
      const result = await requireAdminSession();
      expect(result).toBeDefined();
      expect(result?.status).toBe(401);
    });

    test('returns 403 response if authenticated but not admin', async () => {
      const userSession = { user: { name: 'Test', role: 'user' }, expires: '2099-01-01' };
      mockAuth.mockResolvedValueOnce(userSession);
      
      const result = await requireAdminSession();
      expect(result).toBeDefined();
      expect(result?.status).toBe(403);
    });

    test('returns null if authenticated as admin', async () => {
      const adminSession = { user: { name: 'Admin', role: 'admin' }, expires: '2099-01-01' };
      mockAuth.mockResolvedValueOnce(adminSession);
      
      const result = await requireAdminSession();
      expect(result).toBeNull(); // Success condition
    });
  });
});
