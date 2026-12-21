import {
  buildProblemResponse,
  type PlatformStorageHeaderMode,
} from "@/app/lib/platform/problem";
import { StrictDatabaseUnavailableError } from "@/app/lib/platform/resilientRepo";
import type { TenantContext } from "@/app/lib/platform/tenantContext";
import { resolveTenantContext } from "@/app/lib/platform/tenantContext";
import { buildStateFlowResponseHeaders } from "@/app/lib/stateflow/contracts";
import {
  getStateFlowGovernanceRepository,
  type StateFlowGovernanceRepository,
} from "@/app/lib/stateflow/governanceRepository";
import {
  type EnterpriseRole,
  enforceTenantPermission,
  getRolePermissions,
  mapPlatformRoleToEnterpriseRole,
  type StateFlowPermission,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/rbacEngine";
import { getServerSession, isNextDynamicUsageError } from "@/lib/auth-session";

export type StateFlowAuthSource = "auth_session" | "guest_header";

export interface StateFlowAuthSessionUser {
  id?: string | null;
  email?: string | null;
  name?: string | null;
  role?: string | null;
}

export interface StateFlowAuthSession {
  user?: StateFlowAuthSessionUser | null;
}

export interface VerifiedActorMetadata {
  actorId: string;
  email: string | null;
  displayName: string | null;
  enterpriseRole: EnterpriseRole;
  permissions: StateFlowPermission[];
  authSource: StateFlowAuthSource;
  authenticated: boolean;
  enforceAuth: boolean;
  sessionOverridesHeaders: boolean;
}

export type VerifiedTenantResult =
  | { ok: true; tenant: TenantContext; meta: VerifiedActorMetadata }
  | { ok: false; response: Response };

export type SessionResolverFn = () => Promise<StateFlowAuthSession | null>;

let testSessionResolver: SessionResolverFn | null = null;

/** Registers a deterministic session resolver strictly inside non-production tests. */
export function setStateFlowSessionResolverForTest(
  resolver: SessionResolverFn | null,
): void {
  if (process.env.NODE_ENV === "production") {
    return;
  }
  testSessionResolver = resolver;
}

async function defaultSafeAuth(): Promise<StateFlowAuthSession | null> {
  if (testSessionResolver) {
    return testSessionResolver();
  }
  try {
    const session = await getServerSession();
    return (session as StateFlowAuthSession | null) ?? null;
  } catch (error) {
    if (isNextDynamicUsageError(error)) {
      throw error;
    }
    return null;
  }
}

/**
 * Auth is enforced in production unless STATEFLOW_ALLOW_GUEST_DEMO="true",
 * or in any environment when STATEFLOW_ENFORCE_AUTH="true".
 */
export function isStateFlowAuthEnforced(): boolean {
  if (process.env.STATEFLOW_ENFORCE_AUTH === "true") {
    return true;
  }
  if (process.env.STATEFLOW_ENFORCE_AUTH === "false") {
    return false;
  }
  if (
    process.env.NODE_ENV === "production" &&
    process.env.STATEFLOW_ALLOW_GUEST_DEMO !== "true"
  ) {
    return true;
  }
  return false;
}

export function buildVerifiedStateFlowHeaders(
  storageMode: PlatformStorageHeaderMode | "postgresql" = "memory_fallback",
  meta: VerifiedActorMetadata,
  workspaceId: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  const normalizedStorage: PlatformStorageHeaderMode =
    storageMode === "postgresql" ? "prisma_postgres" : storageMode;

  return {
    ...buildStateFlowResponseHeaders(normalizedStorage),
    "X-StateFlow-Workspace": workspaceId,
    "X-StateFlow-Role": meta.enterpriseRole,
    "X-StateFlow-Auth-Source": meta.authSource,
    ...extra,
  };
}

export interface ResolveVerifiedTenantOptions {
  instance: string;
  workspaceIdOverride?: string | null;
  getSession?: SessionResolverFn;
  governanceRepo?: StateFlowGovernanceRepository;
  enforceAuth?: boolean;
}

/**
 * Resolves tenant identity & RBAC role with server-verified Auth.js v5 session precedence.
 * When signed in, workspace member lookup strictly overrides spoofable x-actor-* headers.
 * When unauthenticated, enforces 401 in strict mode or fails open to guest header preview.
 */
export async function resolveVerifiedTenantContext(
  request: Pick<Request, "headers">,
  options: ResolveVerifiedTenantOptions,
): Promise<VerifiedTenantResult> {
  const headerTenant = resolveTenantContext(request.headers);
  const workspaceId =
    options.workspaceIdOverride?.trim() || headerTenant.workspaceId;
  const enforceAuth = options.enforceAuth ?? isStateFlowAuthEnforced();
  const repo = options.governanceRepo ?? getStateFlowGovernanceRepository();
  const session = await (options.getSession ?? defaultSafeAuth)();

  const sessionEmail = session?.user?.email?.trim().toLowerCase() ?? "";
  if (sessionEmail) {
    const members = await repo.listMembers(workspaceId);
    const matchedMember = members.find(
      (member) => member.email.toLowerCase() === sessionEmail,
    );
    const isGlobalPlatformAdmin = session?.user?.role === "admin";

    if (!matchedMember && !isGlobalPlatformAdmin) {
      return {
        ok: false,
        response: buildProblemResponse(
          {
            type: "https://stateflow.local/errors/workspace-membership-required",
            title: "Workspace Membership Required",
            status: 403,
            detail: `Signed-in account '${sessionEmail}' is not provisioned in workspace '${workspaceId}'.`,
            instance: options.instance,
          },
          {
            "X-StateFlow-API-Version": "1.0",
            "X-StateFlow-Workspace": workspaceId,
            "X-StateFlow-Auth-Source": "auth_session",
          },
        ),
      };
    }

    const enterpriseRole: EnterpriseRole = matchedMember
      ? matchedMember.role
      : "ADMIN";
    const actorId = session?.user?.id?.trim() || sessionEmail;
    const displayName =
      matchedMember?.displayName ?? session?.user?.name?.trim() ?? sessionEmail;

    return {
      ok: true,
      tenant: {
        workspaceId,
        actorId,
        actorRole: enterpriseRole,
        schemaVersion: headerTenant.schemaVersion,
      },
      meta: {
        actorId,
        email: sessionEmail,
        displayName,
        enterpriseRole,
        permissions: [...getRolePermissions(enterpriseRole)],
        authSource: "auth_session",
        authenticated: true,
        enforceAuth,
        sessionOverridesHeaders: true,
      },
    };
  }

  if (enforceAuth) {
    return {
      ok: false,
      response: buildProblemResponse(
        {
          type: "https://stateflow.local/errors/authentication-required",
          title: "Authentication Required",
          status: 401,
          detail:
            "Active Auth.js session required. Sign in at /api/auth/signin or enable guest demo mode.",
          instance: options.instance,
        },
        {
          "X-StateFlow-API-Version": "1.0",
          "X-StateFlow-Workspace": workspaceId,
          "X-StateFlow-Auth-Source": "guest_header",
        },
      ),
    };
  }

  const enterpriseRole = mapPlatformRoleToEnterpriseRole(
    headerTenant.actorRole,
  );
  return {
    ok: true,
    tenant: {
      ...headerTenant,
      workspaceId,
    },
    meta: {
      actorId: headerTenant.actorId,
      email: null,
      displayName: null,
      enterpriseRole,
      permissions: [...getRolePermissions(enterpriseRole)],
      authSource: "guest_header",
      authenticated: false,
      enforceAuth: false,
      sessionOverridesHeaders: false,
    },
  };
}

export interface AuthorizeStateFlowOptions
  extends ResolveVerifiedTenantOptions {
  permission: StateFlowPermission;
}

/**
 * Resolves verified tenant session + membership and enforces the required RBAC permission
 * in a single call for App Router handlers.
 */
export async function authorizeStateFlowRequest(
  request: Pick<Request, "headers">,
  options: AuthorizeStateFlowOptions,
): Promise<VerifiedTenantResult> {
  const verified = await resolveVerifiedTenantContext(request, options);
  if (!verified.ok) {
    return verified;
  }
  const denied = enforceTenantPermission(
    verified.tenant,
    options.permission,
    options.instance,
  );
  if (denied) {
    return { ok: false, response: denied };
  }
  return verified;
}

/** Converts StrictDatabaseUnavailableError into a standardized RFC 7807 503 response. */
export function handleStrictDbProblem(
  error: unknown,
  instance: string,
): Response | null {
  if (!(error instanceof StrictDatabaseUnavailableError)) {
    return null;
  }
  return buildProblemResponse(
    {
      type: "https://stateflow.local/errors/database-unavailable",
      title: "Strict Database Storage Unavailable",
      status: 503,
      detail: error.message,
      instance,
    },
    {
      "X-StateFlow-API-Version": "1.0",
      "X-StateFlow-Storage": "memory_fallback",
      "X-StateFlow-Strict-DB": "true",
    },
  );
}

/** Runs a StateFlow App Router handler callback while catching strict DB failures cleanly. */
export async function runWithStrictDbGuard(
  instance: string,
  fn: () => Promise<Response>,
): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    const strictResponse = handleStrictDbProblem(error, instance);
    if (strictResponse) return strictResponse;
    throw error;
  }
}
