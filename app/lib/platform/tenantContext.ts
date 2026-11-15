import { z } from "zod";

export const PlatformActorRoleSchema = z.enum([
  "ADMIN",
  "ARCHITECT",
  "PRESALES",
  "CLIENT",
  "AUDITOR",
  "GUEST",
]);
export type PlatformActorRole = z.infer<typeof PlatformActorRoleSchema>;

export const TenantContextSchema = z.object({
  workspaceId: z.string().min(1).default("default-workspace"),
  actorId: z.string().min(1).default("anonymous-studio-user"),
  actorRole: PlatformActorRoleSchema.default("ARCHITECT"),
  schemaVersion: z.string().min(1).default("1.0"),
});
export type TenantContext = z.infer<typeof TenantContextSchema>;

/** Extracts and validates tenant isolation metadata from request headers with safe defaults. */
export function resolveTenantContext(
  headers?: Headers | Record<string, string | undefined>,
  fallback: Partial<TenantContext> = {},
): TenantContext {
  const readHeader = (key: string): string | undefined => {
    if (!headers) return undefined;
    if (headers instanceof Headers) {
      return headers.get(key) ?? headers.get(key.toLowerCase()) ?? undefined;
    }
    return headers[key] ?? headers[key.toLowerCase()];
  };

  return TenantContextSchema.parse({
    workspaceId:
      readHeader("x-workspace-id") ??
      fallback.workspaceId ??
      "default-workspace",
    actorId:
      readHeader("x-actor-id") ?? fallback.actorId ?? "anonymous-studio-user",
    actorRole: readHeader("x-actor-role") ?? fallback.actorRole ?? "ARCHITECT",
    schemaVersion:
      readHeader("x-schema-version") ?? fallback.schemaVersion ?? "1.0",
  });
}
