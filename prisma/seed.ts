import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminEmail = process.env.ADMIN_TEST_EMAIL ?? 'admin@example.com';

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'Admin User',
    },
    create: {
      email: adminEmail,
      name: 'Admin User',
      emailVerified: new Date(),
    },
  });

  console.log(`[seed] ensured admin user exists: ${adminEmail}`);
}

main()
  .catch((error: unknown) => {
    console.error('[seed] failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
