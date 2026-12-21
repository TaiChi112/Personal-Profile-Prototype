import { PrismaClient } from "@prisma/client";
import { ARCHIVED_CATALOG_ITEMS } from "../lib/vault/archived-catalog-data";
import { seedArchivedCatalogItems } from "../lib/vault/seed-service";

async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await seedArchivedCatalogItems(prisma);
    console.log(
      `[seed-idea-vault] Bundled=${ARCHIVED_CATALOG_ITEMS.length} Inserted=${result.inserted} Skipped=${result.skipped} TotalInDb=${result.total}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("[seed-idea-vault] Failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
