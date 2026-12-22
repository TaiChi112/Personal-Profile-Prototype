import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import {
  deleteWritingArticle,
  getWritingArticleById,
  updateWritingArticle,
} from "@/lib/writing/repository";
import { UpdateWritingArticleSchema } from "@/lib/writing/schema";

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

function getPrismaCode(error: unknown): string {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code)
    : "";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const article = await getWritingArticleById(id);
    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    return NextResponse.json({ article });
  } catch (error) {
    console.error("[admin/writing/[id]] GET failed:", error);
    return NextResponse.json({ error: "Failed to load article" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const rawBody: unknown = await request.json();
    const parsed = UpdateWritingArticleSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid article update payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const article = await updateWritingArticle(id, parsed.data);
    return NextResponse.json({ article });
  } catch (error) {
    const code = getPrismaCode(error);
    if (code === "P2025") {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    if (code === "P2002") {
      return NextResponse.json(
        { error: "An article with this slug already exists" },
        { status: 409 },
      );
    }
    console.error("[admin/writing/[id]] PATCH failed:", error);
    return NextResponse.json({ error: "Failed to update article" }, { status: 500 });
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
    await deleteWritingArticle(id);
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    if (getPrismaCode(error) === "P2025") {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    console.error("[admin/writing/[id]] DELETE failed:", error);
    return NextResponse.json({ error: "Failed to delete article" }, { status: 500 });
  }
}
