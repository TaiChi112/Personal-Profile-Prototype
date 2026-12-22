import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { reader } from "@/app/lib/keystatic";
import { syncBaselineArticlesToDb } from "@/lib/writing/repository";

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

export async function POST() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const raw = await reader.collections.articles.all();
    const baseline = await Promise.all(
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

    const summary = await syncBaselineArticlesToDb(baseline);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("[admin/writing/sync-baseline] POST failed:", error);
    return NextResponse.json(
      { error: "Failed to sync baseline articles" },
      { status: 500 },
    );
  }
}
