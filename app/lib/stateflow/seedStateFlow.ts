import {
  buildSeedMembers,
  buildSeedWorkspaces,
} from "@/app/lib/stateflow/governanceRepository";
import type { PrismaGovernanceClientLike } from "@/app/lib/stateflow/prismaGovernanceAdapter";

/** Idempotently seeds canonical enterprise workspaces and members in PostgreSQL. */
export async function seedDefaultStateFlowWorkspaces(
  prismaClient: PrismaGovernanceClientLike,
): Promise<{ workspaceCount: number; memberCount: number }> {
  const workspaces = buildSeedWorkspaces();
  const members = buildSeedMembers();

  for (const ws of workspaces) {
    await prismaClient.stateFlowWorkspace.upsert({
      where: { id: ws.id },
      update: {
        name: ws.name,
        tier: ws.tier,
      },
      create: {
        id: ws.id,
        slug: ws.slug,
        name: ws.name,
        tier: ws.tier,
        quotaPoints: ws.quotaPoints,
        usedPoints: ws.usedPoints,
        ssoProvider: ws.ssoProvider,
        ssoDomain: ws.ssoDomain ?? null,
        ssoIssuerUrl: ws.ssoIssuerUrl ?? null,
        ssoEnabled: ws.ssoEnabled,
      },
    });
  }

  for (const member of members) {
    await prismaClient.stateFlowWorkspaceMember.upsert({
      where: {
        workspaceId_email: {
          workspaceId: member.workspaceId,
          email: member.email.toLowerCase(),
        },
      },
      update: {
        displayName: member.displayName,
        role: member.role,
      },
      create: {
        id: member.id,
        workspaceId: member.workspaceId,
        email: member.email.toLowerCase(),
        displayName: member.displayName,
        role: member.role,
      },
    });
  }

  return {
    workspaceCount: workspaces.length,
    memberCount: members.length,
  };
}
