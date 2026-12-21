import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminEmail = process.env.ADMIN_TEST_EMAIL ?? 'admin@example.com';
  const adminPassword = process.env.ADMIN_TEST_PASSWORD ?? 'admin123';

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'Admin User',
      role: 'admin',
      emailVerified: true,
    },
    create: {
      email: adminEmail,
      name: 'Admin User',
      role: 'admin',
      emailVerified: true,
    },
  });

  const existingCredential = await prisma.account.findFirst({
    where: {
      userId: adminUser.id,
      providerId: 'credential',
    },
    select: { id: true },
  });

  if (!existingCredential) {
    const hashedPassword = await hashPassword(adminPassword);
    await prisma.account.create({
      data: {
        userId: adminUser.id,
        accountId: adminUser.id,
        providerId: 'credential',
        password: hashedPassword,
      },
    });
  }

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
