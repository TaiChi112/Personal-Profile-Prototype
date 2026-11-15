import { withTimeoutGuard as platformWithTimeoutGuard } from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";
import type { CreateReviewPackageInput } from "@/app/lib/stateflow/contracts";
import { PrismaDurableReviewRepository } from "@/app/lib/stateflow/prismaReviewAdapter";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import {
  type ApprovalAuditEvent,
  type ApprovalAuditEventRole,
  type ApprovalAuditEventType,
  type ClientDecisionRequest,
  type ClientReviewPackage,
  computeAuditEventHash,
  computeSowDiff,
  type ReviewComment,
  type SowGraphDiffResult,
  sha256Hex,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import type { ComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/types";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export const STATEFLOW_DB_TIMEOUT_MS = 2500;

export class ReviewConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewConflictError";
  }
}

export class ReviewNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewNotFoundError";
  }
}

export class ReviewInvalidPinError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewInvalidPinError";
  }
}

export class ReviewPinRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewPinRequiredError";
  }
}

export interface AppendAuditEventInput {
  eventType: ApprovalAuditEventType;
  actorUserId: string;
  actorRole: ApprovalAuditEventRole;
  metadataJson?: Record<string, unknown>;
}

export interface StateFlowReviewRepository {
  createReviewPackage(
    input: CreateReviewPackageInput,
  ): Promise<{ package: ClientReviewPackage; reviewUrl: string }>;
  getByToken(
    reviewToken: string,
    providedPin?: string,
  ): Promise<ClientReviewPackage | null>;
  verifyPin(reviewToken: string, pin: string): Promise<boolean>;
  addComment(
    reviewToken: string,
    comment: Omit<ReviewComment, "id" | "createdAt" | "reviewToken">,
    providedPin?: string,
  ): Promise<ReviewComment>;
  submitDecision(
    reviewToken: string,
    decision: ClientDecisionRequest,
  ): Promise<ClientReviewPackage>;
  appendAuditEvent?(
    reviewToken: string,
    input: AppendAuditEventInput,
  ): Promise<ApprovalAuditEvent | null>;
  getStorageMode(): "memory" | "prisma-opportunistic";
  resetSync?(): void;
}

export interface PrismaReviewClientLike {
  stateFlowWorkflow: {
    findUnique(args: unknown): Promise<unknown | null>;
    create(args: unknown): Promise<unknown>;
  };
  stateFlowWorkflowRevision: {
    create(args: unknown): Promise<unknown>;
    findFirst(args: unknown): Promise<{
      id: string;
      workflowId: string;
      version: number;
      bundleJson: unknown;
      changeNote: string;
      createdAt: Date | string;
    } | null>;
  };
}

export function sanitizeReviewPackage(
  pkg: ClientReviewPackage,
): ClientReviewPackage {
  const clone = JSON.parse(JSON.stringify(pkg)) as ClientReviewPackage;
  delete (clone as Record<string, unknown>).hashedPin;
  delete (clone as Record<string, unknown>).pinHash;
  if (clone.decision && "pin" in (clone.decision as Record<string, unknown>)) {
    delete (clone.decision as Record<string, unknown>).pin;
  }
  const hasPin = Boolean(pkg.hashedPin || pkg.pinHash);
  clone.requiresPin = hasPin;
  clone.hasPin = hasPin;
  if (!clone.auditLog) {
    clone.auditLog = clone.auditEvents ?? [];
  }
  if (!clone.baselineSnapshot) {
    clone.baselineSnapshot = clone.baseline;
  }
  return clone;
}

export function createChallengePackage(
  pkg: ClientReviewPackage,
): ClientReviewPackage {
  return {
    reviewToken: pkg.reviewToken,
    workflowId: pkg.workflowId,
    presetId: pkg.presetId,
    workspaceId: pkg.workspaceId,
    baseline: pkg.baseline,
    baselineSnapshot: pkg.baseline,
    changeOrder: pkg.changeOrder,
    proposedNodes: [],
    proposedEdges: [],
    proposedMetrics: undefined,
    diff: undefined,
    status: pkg.status,
    comments: [],
    auditEvents: [],
    auditLog: [],
    requiresPin: true,
    hasPin: true,
    clientSignatureName: pkg.clientSignatureName,
    clientDecisionNote: pkg.clientDecisionNote,
    clientSignedAt: pkg.clientSignedAt,
    decision: pkg.decision
      ? {
          decision: pkg.decision.decision,
          signerName: pkg.decision.signerName,
          note: pkg.decision.note,
          decisionNote: pkg.decision.decisionNote,
        }
      : undefined,
    createdAt: pkg.createdAt,
    updatedAt: pkg.updatedAt,
  };
}

export class MemoryStateFlowReviewRepository
  implements StateFlowReviewRepository
{
  private packages = new Map<string, ClientReviewPackage>();

  getStorageMode(): "memory" | "prisma-opportunistic" {
    return "memory";
  }

  resetSync(): void {
    this.packages.clear();
  }

  getRawPackage(reviewToken: string): ClientReviewPackage | undefined {
    return this.packages.get(reviewToken);
  }

  setRawPackage(reviewToken: string, pkg: ClientReviewPackage): void {
    this.packages.set(reviewToken, pkg);
  }

  async createReviewPackage(
    input: CreateReviewPackageInput,
  ): Promise<{ package: ClientReviewPackage; reviewUrl: string }> {
    const reviewToken = crypto.randomUUID();
    const now = new Date().toISOString();
    const pin = (input.accessPin ?? input.pin)?.trim();
    const hashedPin = pin ? sha256Hex(pin) : undefined;
    const hasPin = Boolean(hashedPin);

    const presetKey = input.presetId ?? "ecommerce";
    const preset = WORKFLOW_PRESETS[presetKey] ?? WORKFLOW_PRESETS.ecommerce;
    const metrics: ComplexityMetrics = calculateComplexityMetrics(
      input.proposedNodes,
      input.proposedEdges,
      preset.quotaLimit,
      preset.baseCost,
    );

    const diff: SowGraphDiffResult = computeSowDiff(
      input.baseline,
      input.proposedNodes,
      input.proposedEdges,
      metrics,
    );

    const initialAuditPayload = {
      id: `audit_${crypto.randomUUID()}`,
      workflowId: input.workflowId,
      workspaceId: input.workspaceId ?? "default-workspace",
      eventType: "CHANGE_ORDER_SUBMITTED" as const,
      actorUserId: input.authorUserId ?? "usr_architect",
      actorRole: (input.authorRole ?? "ARCHITECT") as ApprovalAuditEventRole,
      metadataJson: {
        changeOrderId: input.changeOrder.id,
        changeOrderNumber: input.changeOrder.changeOrderNumber,
        pointsDelta: input.changeOrder.deltaPoints,
        costDeltaThb: input.changeOrder.deltaCostThb,
      },
      previousHash: "0".repeat(64),
      createdAt: now,
    };

    const genesisHash = computeAuditEventHash(
      initialAuditPayload,
      "0".repeat(64),
    );
    const initialAuditEvent: ApprovalAuditEvent = {
      ...initialAuditPayload,
      eventHash: genesisHash,
      currentHash: genesisHash,
    };

    const rawPackage: ClientReviewPackage = {
      reviewToken,
      workflowId: input.workflowId,
      presetId: input.presetId ?? "ecommerce",
      workspaceId: input.workspaceId ?? "default-workspace",
      baseline: input.baseline,
      baselineSnapshot: input.baseline,
      changeOrder: {
        ...input.changeOrder,
        clientReviewToken: reviewToken,
      },
      proposedNodes: input.proposedNodes,
      proposedEdges: input.proposedEdges,
      proposedMetrics: metrics as unknown as Record<string, unknown>,
      diff,
      status: "PENDING_CLIENT_APPROVAL",
      comments: [],
      auditEvents: [initialAuditEvent],
      auditLog: [initialAuditEvent],
      requiresPin: hasPin,
      hasPin,
      hashedPin,
      pinHash: hashedPin,
      createdAt: now,
      updatedAt: now,
    };

    this.packages.set(reviewToken, rawPackage);

    return {
      package: sanitizeReviewPackage(rawPackage),
      reviewUrl: `/projects/stateflow-ai/review/${reviewToken}`,
    };
  }

  async getByToken(
    reviewToken: string,
    providedPin?: string,
  ): Promise<ClientReviewPackage | null> {
    const raw = this.packages.get(reviewToken);
    if (!raw) return null;

    const hasPin = Boolean(raw.hashedPin || raw.pinHash);
    if (!hasPin) {
      return sanitizeReviewPackage(raw);
    }

    const storedPinHash = raw.hashedPin || raw.pinHash;
    if (providedPin && sha256Hex(providedPin.trim()) === storedPinHash) {
      return sanitizeReviewPackage(raw);
    }

    return createChallengePackage(raw);
  }

  async verifyPin(reviewToken: string, pin: string): Promise<boolean> {
    const raw = this.packages.get(reviewToken);
    if (!raw) return false;
    const storedPinHash = raw.hashedPin || raw.pinHash;
    if (!storedPinHash) return true;
    return sha256Hex(pin.trim()) === storedPinHash;
  }

  async addComment(
    reviewToken: string,
    comment: Omit<ReviewComment, "id" | "createdAt" | "reviewToken">,
    providedPin?: string,
  ): Promise<ReviewComment> {
    const raw = this.packages.get(reviewToken);
    if (!raw) {
      throw new ReviewNotFoundError(
        `Review package '${reviewToken}' not found.`,
      );
    }

    const storedPinHash = raw.hashedPin || raw.pinHash;
    if (storedPinHash) {
      const pinCandidate =
        providedPin ?? (comment as { pin?: string }).pin?.trim();
      if (!pinCandidate || sha256Hex(pinCandidate) !== storedPinHash) {
        throw new ReviewInvalidPinError("Invalid review PIN passcode");
      }
    }

    const commentId = `comment_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const newComment: ReviewComment = {
      id: commentId,
      reviewToken,
      targetType: comment.targetType ?? "WORKFLOW",
      targetId: comment.targetId,
      targetLabel: comment.targetLabel,
      authorName: comment.authorName.trim(),
      authorRole: comment.authorRole ?? "CLIENT",
      message: comment.message.trim(),
      createdAt: now,
    };

    const lastEvent = raw.auditEvents[raw.auditEvents.length - 1];
    const prevHash =
      lastEvent?.currentHash ?? lastEvent?.eventHash ?? "0".repeat(64);

    const auditPayload = {
      id: `audit_${crypto.randomUUID()}`,
      workflowId: raw.workflowId,
      workspaceId: raw.workspaceId ?? "default-workspace",
      eventType: "REVIEW_COMMENT_ADDED" as const,
      actorUserId: newComment.authorName,
      actorRole:
        newComment.authorRole === "ARCHITECT" ||
        newComment.authorRole === "PRESALES"
          ? newComment.authorRole
          : ("CLIENT" as const),
      metadataJson: {
        commentId,
        targetType: newComment.targetType,
        targetId: newComment.targetId ?? null,
      },
      previousHash: prevHash,
      createdAt: now,
    };

    const eventHash = computeAuditEventHash(auditPayload, prevHash);
    const auditEvent: ApprovalAuditEvent = {
      ...auditPayload,
      eventHash,
      currentHash: eventHash,
    };

    raw.comments.push(newComment);
    raw.auditEvents.push(auditEvent);
    raw.auditLog = raw.auditEvents;
    raw.updatedAt = now;

    return newComment;
  }

  async submitDecision(
    reviewToken: string,
    decision: ClientDecisionRequest,
  ): Promise<ClientReviewPackage> {
    const raw = this.packages.get(reviewToken);
    if (!raw) {
      throw new ReviewNotFoundError(
        `Review package '${reviewToken}' not found.`,
      );
    }

    if (raw.status === "APPROVED" || raw.status === "REJECTED") {
      throw new ReviewConflictError(
        `Review package '${reviewToken}' has already been finalized as '${raw.status}' and is immutable.`,
      );
    }

    const storedPinHash = raw.hashedPin || raw.pinHash;
    if (storedPinHash) {
      if (
        !decision.pin?.trim() ||
        sha256Hex(decision.pin.trim()) !== storedPinHash
      ) {
        throw new ReviewInvalidPinError("Invalid review PIN passcode");
      }
    }

    const now = new Date().toISOString();
    const finalStatus = decision.decision;
    const signerName = decision.signerName.trim();
    const note = (decision.decisionNote ?? decision.note)?.trim() ?? "";

    const { pin: _pin, ...cleanDecision } = decision as Record<string, unknown>;

    raw.status = finalStatus;
    raw.clientSignatureName = signerName;
    raw.clientDecisionNote = note;
    raw.clientSignedAt = now;
    raw.decision = cleanDecision as unknown as ClientDecisionRequest;
    raw.changeOrder.status = finalStatus;

    const lastEvent = raw.auditEvents[raw.auditEvents.length - 1];
    const prevHash =
      lastEvent?.currentHash ?? lastEvent?.eventHash ?? "0".repeat(64);

    const auditPayload = {
      id: `audit_${crypto.randomUUID()}`,
      workflowId: raw.workflowId,
      workspaceId: raw.workspaceId ?? "default-workspace",
      eventType:
        finalStatus === "APPROVED"
          ? ("CHANGE_ORDER_APPROVED" as const)
          : ("CHANGE_ORDER_REJECTED" as const),
      actorUserId: signerName,
      actorRole: "CLIENT" as const,
      metadataJson: {
        decision: finalStatus,
        signerName,
        note: note || null,
      },
      previousHash: prevHash,
      createdAt: now,
    };

    const eventHash = computeAuditEventHash(auditPayload, prevHash);
    const auditEvent: ApprovalAuditEvent = {
      ...auditPayload,
      eventHash,
      currentHash: eventHash,
    };

    raw.auditEvents.push(auditEvent);
    raw.auditLog = raw.auditEvents;
    raw.updatedAt = now;

    return sanitizeReviewPackage(raw);
  }

  async appendAuditEvent(
    reviewToken: string,
    input: AppendAuditEventInput,
  ): Promise<ApprovalAuditEvent | null> {
    const raw = this.packages.get(reviewToken);
    if (!raw) return null;

    const now = new Date().toISOString();
    const lastEvent = raw.auditEvents[raw.auditEvents.length - 1];
    const prevHash =
      lastEvent?.currentHash ?? lastEvent?.eventHash ?? "0".repeat(64);

    const payload = {
      id: `audit_${crypto.randomUUID()}`,
      workflowId: raw.workflowId,
      workspaceId: raw.workspaceId ?? "default-workspace",
      eventType: input.eventType,
      actorUserId: input.actorUserId.trim() || "auditor",
      actorRole: input.actorRole,
      metadataJson: input.metadataJson ?? {},
      previousHash: prevHash,
      createdAt: now,
    };

    const eventHash = computeAuditEventHash(payload, prevHash);
    const auditEvent: ApprovalAuditEvent = {
      ...payload,
      eventHash,
      currentHash: eventHash,
    };

    raw.auditEvents.push(auditEvent);
    raw.auditLog = raw.auditEvents;
    raw.updatedAt = now;
    return auditEvent;
  }
}

export async function withTimeoutGuard<T>(
  operation: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  return platformWithTimeoutGuard(
    operation,
    timeoutMs,
    label,
    "stateflow-review-repo",
  );
}

export class PrismaOpportunisticStateFlowReviewRepository
  implements StateFlowReviewRepository
{
  private readonly prismaClient: PrismaReviewClientLike;
  private readonly fallback: MemoryStateFlowReviewRepository;
  private readonly timeoutMs: number;
  private readonly hasDatabaseConnection: () => boolean;
  private currentStorageMode: "memory" | "prisma-opportunistic";

  constructor(
    options: {
      prismaClient?: PrismaReviewClientLike;
      fallback?: MemoryStateFlowReviewRepository;
      timeoutMs?: number;
      hasDatabaseConnection?: () => boolean;
    } = {},
  ) {
    this.prismaClient =
      options.prismaClient ??
      (defaultPrisma as unknown as PrismaReviewClientLike);
    this.fallback = options.fallback ?? new MemoryStateFlowReviewRepository();
    this.timeoutMs = options.timeoutMs ?? STATEFLOW_DB_TIMEOUT_MS;
    this.hasDatabaseConnection =
      options.hasDatabaseConnection ??
      (() => Boolean(process.env.DATABASE_URL?.trim()));
    this.currentStorageMode = this.hasDatabaseConnection()
      ? "prisma-opportunistic"
      : "memory";
  }

  getStorageMode(): "memory" | "prisma-opportunistic" {
    return this.currentStorageMode;
  }

  resetSync(): void {
    this.fallback.resetSync();
  }

  async createReviewPackage(
    input: CreateReviewPackageInput,
  ): Promise<{ package: ClientReviewPackage; reviewUrl: string }> {
    const memResult = await this.fallback.createReviewPackage(input);
    if (!this.hasDatabaseConnection()) {
      this.currentStorageMode = "memory";
      return memResult;
    }

    try {
      await withTimeoutGuard(
        (async () => {
          try {
            const existing =
              await this.prismaClient.stateFlowWorkflow.findUnique({
                where: { id: input.workflowId },
              });
            if (!existing) {
              await this.prismaClient.stateFlowWorkflow.create({
                data: {
                  id: input.workflowId,
                  presetId: input.presetId ?? "ecommerce",
                  title: `Workflow ${input.workflowId}`,
                  description:
                    "Auto-created parent workflow for review package",
                  nodesJson: input.proposedNodes,
                  edgesJson: input.proposedEdges,
                  metricsJson: input.proposedMetrics ?? {},
                },
              });
            }
          } catch {
            // Parent workflow existence check is best-effort
          }

          let nextVersion = 1;
          try {
            const latestRev =
              await this.prismaClient.stateFlowWorkflowRevision.findFirst({
                where: { workflowId: input.workflowId },
                orderBy: { version: "desc" },
              });
            if (latestRev?.version) {
              nextVersion = latestRev.version + 1;
            }
          } catch {
            // Version resolution fallback
          }

          const rawPkg = this.fallback.getRawPackage(
            memResult.package.reviewToken,
          );
          if (rawPkg) {
            await this.prismaClient.stateFlowWorkflowRevision.create({
              data: {
                workflowId: input.workflowId,
                version: nextVersion,
                changeNote: `STATEFLOW_REVIEW_PACKAGE:${memResult.package.reviewToken}`,
                bundleJson: rawPkg,
              },
            });
          }
        })(),
        this.timeoutMs,
        "createReviewPackage",
      );
      this.currentStorageMode = "prisma-opportunistic";
    } catch (error) {
      this.currentStorageMode = "memory";
      const message =
        error instanceof Error ? error.message : String(error ?? "unknown");
      console.warn(
        `[stateflow-review-repo] Failover to memory on createReviewPackage: ${message}`,
      );
    }

    return memResult;
  }

  async getByToken(
    reviewToken: string,
    providedPin?: string,
  ): Promise<ClientReviewPackage | null> {
    const memPkg = await this.fallback.getByToken(reviewToken, providedPin);
    if (memPkg) return memPkg;

    if (!this.hasDatabaseConnection()) {
      return null;
    }

    try {
      const row = await withTimeoutGuard(
        this.prismaClient.stateFlowWorkflowRevision.findFirst({
          where: {
            changeNote: `STATEFLOW_REVIEW_PACKAGE:${reviewToken}`,
          },
          orderBy: { createdAt: "desc" },
        }),
        this.timeoutMs,
        "getByToken",
      );

      if (row?.bundleJson) {
        const rawPkg =
          typeof row.bundleJson === "string"
            ? (JSON.parse(row.bundleJson) as ClientReviewPackage)
            : (row.bundleJson as ClientReviewPackage);
        this.fallback.setRawPackage(reviewToken, rawPkg);
        this.currentStorageMode = "prisma-opportunistic";
        return this.fallback.getByToken(reviewToken, providedPin);
      }
    } catch (error) {
      this.currentStorageMode = "memory";
      const message =
        error instanceof Error ? error.message : String(error ?? "unknown");
      console.warn(
        `[stateflow-review-repo] Failover to memory on getByToken: ${message}`,
      );
    }

    return null;
  }

  async verifyPin(reviewToken: string, pin: string): Promise<boolean> {
    const raw = this.fallback.getRawPackage(reviewToken);
    if (raw) {
      return this.fallback.verifyPin(reviewToken, pin);
    }
    await this.getByToken(reviewToken);
    return this.fallback.verifyPin(reviewToken, pin);
  }

  async addComment(
    reviewToken: string,
    comment: Omit<ReviewComment, "id" | "createdAt" | "reviewToken">,
    providedPin?: string,
  ): Promise<ReviewComment> {
    const newComment = await this.fallback.addComment(
      reviewToken,
      comment,
      providedPin,
    );

    if (this.hasDatabaseConnection()) {
      const raw = this.fallback.getRawPackage(reviewToken);
      if (raw) {
        if (
          raw.decision &&
          "pin" in (raw.decision as Record<string, unknown>)
        ) {
          delete (raw.decision as Record<string, unknown>).pin;
        }
        withTimeoutGuard(
          (async () => {
            let nextVersion = 1;
            try {
              const latestRev =
                await this.prismaClient.stateFlowWorkflowRevision.findFirst({
                  where: { workflowId: raw.workflowId },
                  orderBy: { version: "desc" },
                });
              if (latestRev?.version) {
                nextVersion = latestRev.version + 1;
              }
            } catch {
              // Version fallback
            }

            await this.prismaClient.stateFlowWorkflowRevision.create({
              data: {
                workflowId: raw.workflowId,
                version: nextVersion,
                changeNote: `STATEFLOW_REVIEW_PACKAGE:${reviewToken}`,
                bundleJson: raw,
              },
            });
          })(),
          this.timeoutMs,
          "addComment",
        )
          .then(() => {
            this.currentStorageMode = "prisma-opportunistic";
          })
          .catch(() => {
            this.currentStorageMode = "memory";
          });
      }
    }

    return newComment;
  }

  async submitDecision(
    reviewToken: string,
    decision: ClientDecisionRequest,
  ): Promise<ClientReviewPackage> {
    const updatedPkg = await this.fallback.submitDecision(
      reviewToken,
      decision,
    );

    if (this.hasDatabaseConnection()) {
      const raw = this.fallback.getRawPackage(reviewToken);
      if (raw) {
        if (
          raw.decision &&
          "pin" in (raw.decision as Record<string, unknown>)
        ) {
          delete (raw.decision as Record<string, unknown>).pin;
        }
        withTimeoutGuard(
          (async () => {
            let nextVersion = 1;
            try {
              const latestRev =
                await this.prismaClient.stateFlowWorkflowRevision.findFirst({
                  where: { workflowId: raw.workflowId },
                  orderBy: { version: "desc" },
                });
              if (latestRev?.version) {
                nextVersion = latestRev.version + 1;
              }
            } catch {
              // Version fallback
            }

            await this.prismaClient.stateFlowWorkflowRevision.create({
              data: {
                workflowId: raw.workflowId,
                version: nextVersion,
                changeNote: `STATEFLOW_REVIEW_PACKAGE:${reviewToken}`,
                bundleJson: raw,
              },
            });
          })(),
          this.timeoutMs,
          "submitDecision",
        )
          .then(() => {
            this.currentStorageMode = "prisma-opportunistic";
          })
          .catch(() => {
            this.currentStorageMode = "memory";
          });
      }
    }

    return updatedPkg;
  }

  async appendAuditEvent(
    reviewToken: string,
    input: AppendAuditEventInput,
  ): Promise<ApprovalAuditEvent | null> {
    const evt = await this.fallback.appendAuditEvent(reviewToken, input);
    if (!evt) return null;

    if (this.hasDatabaseConnection()) {
      const raw = this.fallback.getRawPackage(reviewToken);
      if (raw) {
        withTimeoutGuard(
          (async () => {
            await this.prismaClient.stateFlowWorkflowRevision.create({
              data: {
                workflowId: raw.workflowId,
                version: Date.now() % 1_000_000,
                changeNote: `STATEFLOW_AUDIT_EVENT:${reviewToken}:${input.eventType}`,
                bundleJson: raw,
              },
            });
          })(),
          this.timeoutMs,
          "appendAuditEvent",
        )
          .then(() => {
            this.currentStorageMode = "prisma-opportunistic";
          })
          .catch(() => {
            this.currentStorageMode = "memory";
          });
      }
    }

    return evt;
  }
}

export class ResilientStateFlowReviewRepository
  implements StateFlowReviewRepository
{
  private innerRepo: StateFlowReviewRepository;

  constructor(customRepo?: StateFlowReviewRepository) {
    this.innerRepo = customRepo ?? new PrismaDurableReviewRepository();
  }

  getStorageMode(): "memory" | "prisma-opportunistic" {
    return this.innerRepo.getStorageMode();
  }

  resetSync(): void {
    this.innerRepo.resetSync?.();
  }

  createReviewPackage(
    input: CreateReviewPackageInput,
  ): Promise<{ package: ClientReviewPackage; reviewUrl: string }> {
    return this.innerRepo.createReviewPackage(input);
  }

  getByToken(
    reviewToken: string,
    providedPin?: string,
  ): Promise<ClientReviewPackage | null> {
    return this.innerRepo.getByToken(reviewToken, providedPin);
  }

  verifyPin(reviewToken: string, pin: string): Promise<boolean> {
    return this.innerRepo.verifyPin(reviewToken, pin);
  }

  addComment(
    reviewToken: string,
    comment: Omit<ReviewComment, "id" | "createdAt" | "reviewToken">,
    providedPin?: string,
  ): Promise<ReviewComment> {
    return this.innerRepo.addComment(reviewToken, comment, providedPin);
  }

  submitDecision(
    reviewToken: string,
    decision: ClientDecisionRequest,
  ): Promise<ClientReviewPackage> {
    return this.innerRepo.submitDecision(reviewToken, decision);
  }

  appendAuditEvent(
    reviewToken: string,
    input: AppendAuditEventInput,
  ): Promise<ApprovalAuditEvent | null> {
    if (!this.innerRepo.appendAuditEvent) {
      return Promise.resolve(null);
    }
    return this.innerRepo.appendAuditEvent(reviewToken, input);
  }
}

const globalForReviewRepo = globalThis as typeof globalThis & {
  __stateflowActiveReviewRepo?: StateFlowReviewRepository | null;
};

export function getStateFlowReviewRepository(): StateFlowReviewRepository {
  if (!globalForReviewRepo.__stateflowActiveReviewRepo) {
    globalForReviewRepo.__stateflowActiveReviewRepo =
      new ResilientStateFlowReviewRepository();
  }
  return globalForReviewRepo.__stateflowActiveReviewRepo;
}

export function setStateFlowReviewRepository(
  repo: StateFlowReviewRepository | null,
): void {
  globalForReviewRepo.__stateflowActiveReviewRepo = repo;
}
