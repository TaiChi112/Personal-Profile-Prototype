/**
 * Integration test: Better Auth <-> Database round-trip
 *
 * Verifies against a live Postgres database that:
 *   1. Seeded admin user exists with emailVerified=true and role='admin'.
 *   2. Better Auth user + credential account + session can be created and queried.
 *   3. `safeFindUserByEmail` resolves the persisted user without throwing.
 *   4. App relations (Note CRUD) work cleanly for the Better Auth user.
 *   5. Test records are cleaned up cleanly.
 */

import { prisma } from '../../../lib/prisma';
import { safeFindUserByEmail } from '../../../lib/auth';

async function main(): Promise<void> {
  const adminEmail = process.env.ADMIN_TEST_EMAIL ?? 'admin@example.com';
  const seededAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
    select: { id: true, email: true, role: true, emailVerified: true },
  });

  if (!seededAdmin) {
    throw new Error(`[integration] seeded admin user not found: ${adminEmail}`);
  }
  if (!seededAdmin.emailVerified) {
    throw new Error(`[integration] seeded admin emailVerified must be true: ${adminEmail}`);
  }
  if (seededAdmin.role !== 'admin') {
    throw new Error(`[integration] seeded admin role must be 'admin', got '${seededAdmin.role}'`);
  }

  const ts = Date.now();
  const email = `integration-${ts}@example.com`;
  const sessionToken = `ba-session-${ts}`;

  // -- 1. Create Better Auth User + Account + Session -----------------------
  const dbUser = await prisma.user.create({
    data: {
      email,
      name: 'Integration User',
      emailVerified: true,
      role: 'viewer',
    },
    select: { id: true, email: true, name: true, role: true },
  });

  await prisma.account.create({
    data: {
      userId: dbUser.id,
      accountId: `google-integration-${ts}`,
      providerId: 'google',
    },
  });

  const dbSession = await prisma.session.create({
    data: {
      userId: dbUser.id,
      token: sessionToken,
      expiresAt: new Date(Date.now() + 86_400_000),
    },
    include: { user: true },
  });

  if (dbSession.user.email !== email) {
    throw new Error('[integration] session did not link to created Better Auth user');
  }

  // -- 2. Verify fail-open helper -------------------------------------------
  const foundUser = await safeFindUserByEmail(email);
  if (!foundUser || foundUser.id !== dbUser.id) {
    throw new Error('[integration] safeFindUserByEmail did not return created user');
  }

  // -- 3. Verify Note CRUD flow ---------------------------------------------
  const createdNote = await prisma.note.create({
    data: {
      title: 'Integration Flow Note',
      content: 'created during better-auth integration flow',
      userId: dbUser.id,
    },
  });

  const readBack = await prisma.note.findUnique({
    where: { id: createdNote.id },
    include: { user: true },
  });

  if (!readBack || readBack.user.email !== email) {
    throw new Error('[integration] failed to read back note with linked user');
  }

  const updatedNote = await prisma.note.update({
    where: { id: createdNote.id },
    data: { content: 'updated during better-auth integration flow' },
  });

  if (updatedNote.content !== 'updated during better-auth integration flow') {
    throw new Error('[integration] note update failed in integration flow');
  }

  // -- 4. Cleanup -----------------------------------------------------------
  await prisma.note.delete({ where: { id: createdNote.id } });
  await prisma.user.delete({ where: { id: dbUser.id } });

  console.log('[integration] OK: better-auth + db CRUD flow passed');
}

main()
  .catch((error: unknown) => {
    console.error('[integration] FAILED:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
