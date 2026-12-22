import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { reader } from "@/app/lib/keystatic";
import {
  createWritingArticle,
  listWritingArticles,
  mergeBaselineWithDbArticles,
} from "@/lib/writing/repository";
import { CreateWritingArticleSchema } from "@/lib/writing/schema";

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

async function readBaselineArticles() {
  const raw = await reader.collections.articles.all();
  return Promise.all(
    raw.map(async (entry) => {
      const contentLoader = entry.entry.content;
      let content = "";
      if (typeof contentLoader === "function") {
        try {
          const loaded = await (contentLoader as () => Promise<unknown>)();
          content = typeof loaded === "string" ? loaded : "";
        } catch {
          content = "";
        }
      }
      return {
        slug: entry.slug,
        title: entry.entry.title || "",
        excerpt: entry.entry.excerpt || "",
        content,
        publishedAt: entry.entry.publishedAt || "",
        readTime: entry.entry.readTime || "5 min",
        tags: entry.entry.tags ? [...entry.entry.tags] : [],
      };
    }),
  );
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const [baseline, dbRows] = await Promise.all([
      readBaselineArticles(),
      listWritingArticles(),
    ]);
    const articles = mergeBaselineWithDbArticles(baseline, dbRows, {
      includeNonPublic: true,
    });
    return NextResponse.json({
      articles,
      total: articles.length,
      dbCount: dbRows.length,
      baselineCount: baseline.length,
    });
  } catch (error) {
    console.error("[admin/writing] GET failed:", error);
    return NextResponse.json({ error: "Failed to load writing articles" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const rawBody: unknown = await request.json();
    const parsed = CreateWritingArticleSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid article payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const article = await createWritingArticle(parsed.data);
    return NextResponse.json({ article }, { status: 201 });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2002") {
      return NextResponse.json(
        { error: "An article with this slug already exists" },
        { status: 409 },
      );
    }
    console.error("[admin/writing] POST failed:", error);
    return NextResponse.json({ error: "Failed to create article" }, { status: 500 });
  }
}
