import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import prisma from "@/lib/prisma";
import { seedArchivedCatalogItems } from "@/lib/vault/seed-service";

export async function POST() {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await seedArchivedCatalogItems(prisma);
    return NextResponse.json({
      ok: true,
      inserted: result.inserted,
      skipped: result.skipped,
      total: result.total,
    });
  } catch (error) {
    console.error("[admin/vault/seed] POST failed:", error);
    return NextResponse.json({ error: "Failed to sync archived prototypes" }, { status: 500 });
  }
}
