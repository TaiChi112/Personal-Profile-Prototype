import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "@/lib/auth-session";
import { CreateResumeVersionInputSchema } from "@/lib/resume/schema";
import {
  createResumeVersion,
  listResumeVersions,
  seedInitialResumeVersionsIfEmpty,
} from "@/lib/resume/repository";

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

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  if (url.searchParams.get("seed") === "1") {
    await seedInitialResumeVersionsIfEmpty(auth.session.user.email);
  }

  try {
    const versions = await listResumeVersions();
    return NextResponse.json({ versions });
  } catch (error) {
    console.error("[admin/resume/versions] GET failed:", error);
    return NextResponse.json({ error: "Failed to load resume versions" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const rawBody: unknown = await request.json();
    const parsed = CreateResumeVersionInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid resume version payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const version = await createResumeVersion(parsed.data, auth.session.user.email);
    if (parsed.data.publishNow) {
      revalidatePath("/resume");
    }

    return NextResponse.json({ version }, { status: 201 });
  } catch (error) {
    console.error("[admin/resume/versions] POST failed:", error);
    return NextResponse.json({ error: "Failed to create resume version" }, { status: 500 });
  }
}
