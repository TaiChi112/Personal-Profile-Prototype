import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "@/lib/auth-session";
import { publishResumeVersion } from "@/lib/resume/repository";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const version = await publishResumeVersion(id);
    if (!version) {
      return NextResponse.json({ error: "Resume version not found" }, { status: 404 });
    }
    revalidatePath("/resume");
    return NextResponse.json({ version });
  } catch (error) {
    console.error("[admin/resume/versions/:id/publish] POST failed:", error);
    return NextResponse.json({ error: "Failed to publish resume version" }, { status: 500 });
  }
}
