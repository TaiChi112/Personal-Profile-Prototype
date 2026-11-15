import {
  isStrictDbMode,
  StrictDatabaseUnavailableError,
  withTimeoutGuard,
} from "@/app/lib/platform/resilientRepo";
import { prisma as defaultPrisma } from "@/app/lib/prisma";
import type { CreateReviewPackageInput } from "@/app/lib/stateflow/contracts";
import {
  buildChainedAuditEvent,
  getLastAuditHash,
  mapPackageRow,
  type PrismaDurableReviewClientLike,
  toAuditCreateData,
} from "@/app/lib/stateflow/prismaReviewMappers";
import {
  type AppendAuditEventInput,
  createChallengePackage,
  MemoryStateFlowReviewRepository,
  ReviewConflictError,
  ReviewInvalidPinError,
  ReviewNotFoundError,
  STATEFLOW_DB_TIMEOUT_MS,
  type StateFlowReviewRepository,
  sanitizeReviewPackage,
} from "@/app/lib/stateflow/reviewRepository";
import { calculateComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/complexityEngine";
import {
  type ApprovalAuditEvent,
  type ApprovalAuditEventRole,
  type ClientDecisionRequest,
  type ClientReviewPackage,
  computeSowDiff,
  type ReviewComment,
  sha256Hex,
} from "@/app/projects/(micro-apps)/stateflow-ai/engine/sowDiffEngine";
import type { ComplexityMetrics } from "@/app/projects/(micro-apps)/stateflow-ai/engine/types";
import { WORKFLOW_PRESETS } from "@/app/projects/(micro-apps)/stateflow-ai/store/presets";

export type { PrismaDurableReviewClientLike };

/** Normalized PostgreSQL adapter for client review packages, inline comments, and hash-chained audits. */
export class PrismaDurableReviewRepository
  implements StateFlowReviewRepository
{
  private readonly prismaClient: PrismaDurableReviewClientLike;
  private readonly fallback: MemoryStateFlowReviewRepository;
  private readonly timeoutMs: number;
  private readonly hasDatabaseConnection: () => boolean;
  private readonly strictMode: () => boolean;
  private currentStorageMode: "memory" | "prisma-opportunistic";

  constructor(
    options: {
      prismaClient?: PrismaDurableReviewClientLike;
      fallback?: MemoryStateFlowReviewRepository;
      timeoutMs?: number;
      hasDatabaseConnection?: () => boolean;
      strictMode?: boolean | (() => boolean);
    } = {},
  ) {
    this.prismaClient =
      options.prismaClient ??
      (defaultPrisma as unknown as PrismaDurableReviewClientLike);
    this.fallback = options.fallback ?? new MemoryStateFlowReviewRepository();
    this.timeoutMs = options.timeoutMs ?? STATEFLOW_DB_TIMEOUT_MS;
    this.hasDatabaseConnection =
      options.hasDatabaseConnection ??
      (() => Boolean(process.env.DATABASE_URL?.trim()));
    const strictOpt = options.strictMode;
    this.strictMode =
      typeof strictOpt === "function"
        ? strictOpt
        : strictOpt !== undefined
          ? () => strictOpt
          : isStrictDbMode;
    this.currentStorageMode = this.hasDatabaseConnection()
      ? "prisma-opportunistic"
      : "memory";
  }

  private assertStrictOrFallback<T>(
    label: string,
    error: unknown,
    fallbackCall: () => Promise<T>,
  ): Promise<T> {
    this.currentStorageMode = "memory";
    if (this.strictMode()) {
      const reason =
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : "PostgreSQL unavailable while STATEFLOW_STRICT_DB=true.";
      throw new StrictDatabaseUnavailableError(
        `durable-review:${label}`,
        reason,
      );
    }
    return fallbackCall();
  }

  getStorageMode(): "memory" | "prisma-opportunistic" {
    return this.currentStorageMode;
  }

  resetSync(): void {
    this.fallback.resetSync();
  }

  private verifyPinMatch(
    raw: ClientReviewPackage,
    candidate?: string,
  ): boolean {
    const storedPinHash = raw.hashedPin || raw.pinHash;
    if (!storedPinHash) return true;
    return Boolean(candidate && sha256Hex(candidate.trim()) === storedPinHash);
  }

  private assertPinMatch(raw: ClientReviewPackage, candidate?: string): void {
    if (!this.verifyPinMatch(raw, candidate)) {
      throw new ReviewInvalidPinError("Invalid review PIN passcode");
    }
  }

  private async fetchRawFromDb(
    reviewToken: string,
  ): Promise<ClientReviewPackage | null> {
    const row = await withTimeoutGuard(
      this.prismaClient.stateFlowReviewPackage.findUnique({
        where: { reviewToken },
        include: {
          comments: { orderBy: { createdAt: "asc" } },
          auditTrail: { orderBy: { createdAt: "asc" } },
        },
      }),
      this.timeoutMs,
      "durable-review:getByToken",
      "stateflow-review-repo",
    );
    if (!row) return null;
    this.currentStorageMode = "prisma-opportunistic";
    return mapPackageRow(row);
  }

  async createReviewPackage(
    input: CreateReviewPackageInput,
  ): Promise<{ package: ClientReviewPackage; reviewUrl: string }> {
    if (!this.hasDatabaseConnection()) {
      return this.assertStrictOrFallback(
        "create",
        "DATABASE_URL is not configured.",
        () => this.fallback.createReviewPackage(input),
      );
    }

    const reviewToken = crypto.randomUUID();
    const now = new Date().toISOString();
    const pin = (input.accessPin ?? input.pin)?.trim();
    const pinHash = pin ? sha256Hex(pin) : undefined;
    const presetKey = input.presetId ?? "ecommerce";
    const preset = WORKFLOW_PRESETS[presetKey] ?? WORKFLOW_PRESETS.ecommerce;
    const metrics: ComplexityMetrics = calculateComplexityMetrics(
      input.proposedNodes,
      input.proposedEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
    const diff = computeSowDiff(
      input.baseline,
      input.proposedNodes,
      input.proposedEdges,
      metrics,
    );
    const workspaceId = input.workspaceId ?? "default-workspace";
    const initialAudit = buildChainedAuditEvent({
      workflowId: input.workflowId,
      workspaceId,
      eventType: "CHANGE_ORDER_SUBMITTED",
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
    });

    try {
      const createdRow = await withTimeoutGuard(
        this.prismaClient.stateFlowReviewPackage.create({
          data: {
            reviewToken,
            workflowId: input.workflowId,
            workspaceId,
            presetId: presetKey,
            changeOrderId: input.changeOrder.id,
            status: "PENDING_CLIENT_APPROVAL",
            pinHash: pinHash ?? null,
            baselineJson: input.baseline,
            changeOrderJson: {
              ...input.changeOrder,
              clientReviewToken: reviewToken,
            },
            proposedNodesJson: input.proposedNodes,
            proposedEdgesJson: input.proposedEdges,
            proposedMetricsJson: metrics,
            diffSummaryJson: diff,
            creatorName:
              input.creatorName ?? input.changeOrder.requestedBy ?? "Architect",
            createdAt: new Date(now),
            updatedAt: new Date(now),
            auditTrail: {
              create: toAuditCreateData(initialAudit),
            },
          },
          include: {
            comments: { orderBy: { createdAt: "asc" } },
            auditTrail: { orderBy: { createdAt: "asc" } },
          },
        }),
        this.timeoutMs,
        "durable-review:create",
        "stateflow-review-repo",
      );

      this.currentStorageMode = "prisma-opportunistic";
      const mapped = mapPackageRow(createdRow);
      this.fallback.setRawPackage(reviewToken, mapped);
      return {
        package: sanitizeReviewPackage(mapped),
        reviewUrl: `/projects/stateflow-ai/review/${reviewToken}`,
      };
    } catch (error) {
      return this.assertStrictOrFallback("create", error, () =>
        this.fallback.createReviewPackage(input),
      );
    }
  }

  async getByToken(
    reviewToken: string,
    providedPin?: string,
  ): Promise<ClientReviewPackage | null> {
    if (!this.hasDatabaseConnection()) {
      return this.assertStrictOrFallback(
        "getByToken",
        "DATABASE_URL is not configured.",
        () => this.fallback.getByToken(reviewToken, providedPin),
      );
    }
    try {
      const dbPkg = await this.fetchRawFromDb(reviewToken);
      if (dbPkg) {
        this.fallback.setRawPackage(reviewToken, dbPkg);
        return this.verifyPinMatch(dbPkg, providedPin)
          ? sanitizeReviewPackage(dbPkg)
          : createChallengePackage(dbPkg);
      }
    } catch (error) {
      return this.assertStrictOrFallback("getByToken", error, () =>
        this.fallback.getByToken(reviewToken, providedPin),
      );
    }
    return this.fallback.getByToken(reviewToken, providedPin);
  }

  async verifyPin(reviewToken: string, pin: string): Promise<boolean> {
    if (!this.hasDatabaseConnection()) {
      return this.assertStrictOrFallback(
        "verifyPin",
        "DATABASE_URL is not configured.",
        () => this.fallback.verifyPin(reviewToken, pin),
      );
    }
    try {
      const dbPkg = await this.fetchRawFromDb(reviewToken);
      if (dbPkg) {
        this.fallback.setRawPackage(reviewToken, dbPkg);
        return this.verifyPinMatch(dbPkg, pin);
      }
    } catch (error) {
      return this.assertStrictOrFallback("verifyPin", error, () =>
        this.fallback.verifyPin(reviewToken, pin),
      );
    }
    return this.fallback.verifyPin(reviewToken, pin);
  }

  async addComment(
    reviewToken: string,
    comment: Omit<ReviewComment, "id" | "createdAt" | "reviewToken">,
    providedPin?: string,
  ): Promise<ReviewComment> {
    if (!this.hasDatabaseConnection()) {
      return this.assertStrictOrFallback(
        "addComment",
        "DATABASE_URL is not configured.",
        () => this.fallback.addComment(reviewToken, comment, providedPin),
      );
    }

    let raw: ClientReviewPackage | null = null;
    try {
      raw = await this.fetchRawFromDb(reviewToken);
    } catch (error) {
      return this.assertStrictOrFallback("addComment", error, () =>
        this.fallback.addComment(reviewToken, comment, providedPin),
      );
    }
    if (!raw) {
      return this.fallback.addComment(reviewToken, comment, providedPin);
    }

    this.assertPinMatch(raw, providedPin ?? (comment as { pin?: string }).pin);

    const commentId = `comment_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const authorRole = comment.authorRole ?? "CLIENT";
    const prevHash = getLastAuditHash(raw);
    const auditEvent = buildChainedAuditEvent({
      workflowId: raw.workflowId,
      workspaceId: raw.workspaceId ?? "default-workspace",
      eventType: "REVIEW_COMMENT_ADDED",
      actorUserId: comment.authorName.trim(),
      actorRole:
        authorRole === "ARCHITECT" || authorRole === "PRESALES"
          ? authorRole
          : "CLIENT",
      metadataJson: {
        commentId,
        targetType: comment.targetType ?? "WORKFLOW",
        targetId: comment.targetId ?? null,
      },
      previousHash: prevHash,
      createdAt: now,
    });

    try {
      await withTimeoutGuard(
        Promise.all([
          this.prismaClient.stateFlowReviewComment.create({
            data: {
              id: commentId,
              reviewToken,
              targetType: comment.targetType ?? "WORKFLOW",
              targetId: comment.targetId ?? "WORKFLOW",
              targetLabel: comment.targetLabel ?? null,
              authorName: comment.authorName.trim(),
              authorRole,
              body: comment.message.trim(),
              createdAt: new Date(now),
            },
          }),
          this.prismaClient.stateFlowApprovalAuditEvent.create({
            data: toAuditCreateData(auditEvent, reviewToken),
          }),
        ]),
        this.timeoutMs,
        "durable-review:addComment",
        "stateflow-review-repo",
      );
      this.currentStorageMode = "prisma-opportunistic";
      return {
        id: commentId,
        reviewToken,
        targetType: comment.targetType ?? "WORKFLOW",
        targetId: comment.targetId,
        targetLabel: comment.targetLabel,
        authorName: comment.authorName.trim(),
        authorRole,
        message: comment.message.trim(),
        createdAt: now,
      };
    } catch (error) {
      return this.assertStrictOrFallback("addComment", error, () => {
        this.fallback.setRawPackage(reviewToken, raw);
        return this.fallback.addComment(reviewToken, comment, providedPin);
      });
    }
  }

  async submitDecision(
    reviewToken: string,
    decision: ClientDecisionRequest,
  ): Promise<ClientReviewPackage> {
    if (!this.hasDatabaseConnection()) {
      return this.assertStrictOrFallback(
        "submitDecision",
        "DATABASE_URL is not configured.",
        () => this.fallback.submitDecision(reviewToken, decision),
      );
    }

    let raw: ClientReviewPackage | null = null;
    try {
      raw = await this.fetchRawFromDb(reviewToken);
    } catch (error) {
      return this.assertStrictOrFallback("submitDecision", error, () =>
        this.fallback.submitDecision(reviewToken, decision),
      );
    }

    if (!raw) {
      const memPkg = await this.fallback.getByToken(reviewToken);
      if (!memPkg) {
        throw new ReviewNotFoundError(
          `Review package '${reviewToken}' not found.`,
        );
      }
      return this.fallback.submitDecision(reviewToken, decision);
    }

    if (raw.status === "APPROVED" || raw.status === "REJECTED") {
      throw new ReviewConflictError(
        `Review package '${reviewToken}' has already been finalized as '${raw.status}' and is immutable.`,
      );
    }

    this.assertPinMatch(raw, decision.pin);

    const now = new Date().toISOString();
    const finalStatus = decision.decision;
    const signerName = decision.signerName.trim();
    const note = (decision.decisionNote ?? decision.note)?.trim() ?? "";
    const prevHash = getLastAuditHash(raw);
    const auditEvent = buildChainedAuditEvent({
      workflowId: raw.workflowId,
      workspaceId: raw.workspaceId ?? "default-workspace",
      eventType:
        finalStatus === "APPROVED"
          ? "CHANGE_ORDER_APPROVED"
          : "CHANGE_ORDER_REJECTED",
      actorUserId: signerName,
      actorRole: "CLIENT",
      metadataJson: {
        decision: finalStatus,
        signerName,
        note: note || null,
      },
      previousHash: prevHash,
      createdAt: now,
    });

    try {
      const updatedRow = await withTimeoutGuard(
        this.prismaClient.stateFlowReviewPackage.update({
          where: { reviewToken },
          data: {
            status: finalStatus,
            decisionSignerName: signerName,
            decisionComment: note,
            decidedAt: new Date(now),
            updatedAt: new Date(now),
            changeOrderJson: { ...raw.changeOrder, status: finalStatus },
            auditTrail: {
              create: toAuditCreateData(auditEvent),
            },
          },
          include: {
            comments: { orderBy: { createdAt: "asc" } },
            auditTrail: { orderBy: { createdAt: "asc" } },
          },
        }),
        this.timeoutMs,
        "durable-review:submitDecision",
        "stateflow-review-repo",
      );
      this.currentStorageMode = "prisma-opportunistic";
      const mapped = mapPackageRow(updatedRow);
      this.fallback.setRawPackage(reviewToken, mapped);
      return sanitizeReviewPackage(mapped);
    } catch (error) {
      return this.assertStrictOrFallback("submitDecision", error, () => {
        this.fallback.setRawPackage(reviewToken, raw);
        return this.fallback.submitDecision(reviewToken, decision);
      });
    }
  }

  async appendAuditEvent(
    reviewToken: string,
    input: AppendAuditEventInput,
  ): Promise<ApprovalAuditEvent | null> {
    if (!this.hasDatabaseConnection()) {
      return this.assertStrictOrFallback(
        "appendAuditEvent",
        "DATABASE_URL is not configured.",
        () => this.fallback.appendAuditEvent(reviewToken, input),
      );
    }

    try {
      const raw = await this.fetchRawFromDb(reviewToken);
      if (!raw) return this.fallback.appendAuditEvent(reviewToken, input);

      const now = new Date().toISOString();
      const prevHash = getLastAuditHash(raw);
      const auditEvent = buildChainedAuditEvent({
        workflowId: raw.workflowId,
        workspaceId: raw.workspaceId ?? "default-workspace",
        eventType: input.eventType,
        actorUserId: input.actorUserId.trim() || "auditor",
        actorRole: input.actorRole,
        metadataJson: input.metadataJson ?? {},
        previousHash: prevHash,
        createdAt: now,
      });

      await withTimeoutGuard(
        this.prismaClient.stateFlowApprovalAuditEvent.create({
          data: toAuditCreateData(auditEvent, reviewToken),
        }),
        this.timeoutMs,
        "durable-review:appendAuditEvent",
        "stateflow-review-repo",
      );
      this.currentStorageMode = "prisma-opportunistic";
      return auditEvent;
    } catch (error) {
      return this.assertStrictOrFallback("appendAuditEvent", error, () =>
        this.fallback.appendAuditEvent(reviewToken, input),
      );
    }
  }
}
