import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "@/lib/auth-session";
import { seedInitialResumeVersionsIfEmpty } from "@/lib/resume/repository";

export async function POST() {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await seedInitialResumeVersionsIfEmpty(session.user.email);
    if (result.seeded) {
      revalidatePath("/resume");
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("[admin/resume/seed] POST failed:", error);
    return NextResponse.json({ error: "Failed to seed resume history" }, { status: 500 });
  }
}
