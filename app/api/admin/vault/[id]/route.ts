import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { deleteVaultItem, getVaultItemById, updateVaultItem } from "@/lib/vault/repository";
import { UpdateVaultItemSchema } from "@/lib/vault/schema";

interface RouteContext {
  params: Promise<{ id: string }>;
}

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

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const item = await getVaultItemById(id);
    if (!item) {
      return NextResponse.json({ error: "Vault item not found" }, { status: 404 });
    }
    return NextResponse.json({ item });
  } catch (error) {
    console.error("[admin/vault/[id]] GET failed:", error);
    return NextResponse.json({ error: "Failed to load vault item" }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const rawBody: unknown = await request.json();
    const parsed = UpdateVaultItemSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vault update payload", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const item = await updateVaultItem(id, parsed.data);
    return NextResponse.json({ item });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2025") {
      return NextResponse.json({ error: "Vault item not found" }, { status: 404 });
    }
    console.error("[admin/vault/[id]] PATCH failed:", error);
    return NextResponse.json({ error: "Failed to update vault item" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    await deleteVaultItem(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2025") {
      return NextResponse.json({ error: "Vault item not found" }, { status: 404 });
    }
    console.error("[admin/vault/[id]] DELETE failed:", error);
    return NextResponse.json({ error: "Failed to delete vault item" }, { status: 500 });
  }
}
