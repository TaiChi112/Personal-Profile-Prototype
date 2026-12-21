import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { createVaultItem, listVaultItems } from "@/lib/vault/repository";
import {
  CreateVaultItemSchema,
  VaultPrioritySchema,
  VaultStageSchema,
  VaultVisibilitySchema,
} from "@/lib/vault/schema";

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
  const search = url.searchParams.get("search") ?? undefined;
  const tag = url.searchParams.get("tag") ?? undefined;
  const stageParsed = VaultStageSchema.safeParse(url.searchParams.get("stage"));
  const priorityParsed = VaultPrioritySchema.safeParse(url.searchParams.get("priority"));
  const visibilityParsed = VaultVisibilitySchema.safeParse(url.searchParams.get("visibility"));

  try {
    const items = await listVaultItems({
      search,
      tag: tag || undefined,
      stage: stageParsed.success ? stageParsed.data : undefined,
      priority: priorityParsed.success ? priorityParsed.data : undefined,
      visibility: visibilityParsed.success ? visibilityParsed.data : undefined,
    });
    return NextResponse.json({ items, total: items.length });
  } catch (error) {
    console.error("[admin/vault] GET failed:", error);
    return NextResponse.json({ error: "Failed to load vault items" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const rawBody: unknown = await request.json();
    const parsed = CreateVaultItemSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vault item payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const item = await createVaultItem(parsed.data);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2002") {
      return NextResponse.json({ error: "A vault item with this slug already exists" }, { status: 409 });
    }
    console.error("[admin/vault] POST failed:", error);
    return NextResponse.json({ error: "Failed to create vault item" }, { status: 500 });
  }
}
