import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { deleteResumeVersion, getResumeVersionById } from "@/lib/resume/repository";

async function requireAdmin() {
  const session = await getServerSession();
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.user.role !== "admin") {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const version = await getResumeVersionById(id);
    if (!version) {
      return NextResponse.json({ error: "Resume version not found" }, { status: 404 });
    }
    return NextResponse.json({ version });
  } catch (error) {
    console.error("[admin/resume/versions/:id] GET failed:", error);
    return NextResponse.json({ error: "Failed to load resume version" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const result = await deleteResumeVersion(id);
    if (!result.ok) {
      if (result.reason === "not_found") {
        return NextResponse.json({ error: "Resume version not found" }, { status: 404 });
      }
      return NextResponse.json(
        { error: "Cannot delete the currently published live version" },
        { status: 400 },
      );
    }
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("[admin/resume/versions/:id] DELETE failed:", error);
    return NextResponse.json({ error: "Failed to delete resume version" }, { status: 500 });
  }
}
