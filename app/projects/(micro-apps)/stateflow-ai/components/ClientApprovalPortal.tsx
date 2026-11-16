"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Columns2,
  Download,
  Layers,
  Printer,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { generateChangeOrderQuotationMarkdown } from "../engine/codegenEngine";
import { calculateComplexityMetrics } from "../engine/complexityEngine";
import {
  buildComplianceEvidencePack,
  formatCompliancePackMarkdown,
} from "../engine/complianceEngine";
import {
  type ClientDecisionType,
  type ClientReviewPackage,
  computeSowDiff,
} from "../engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "../store/presets";
import {
  type CommentTargetSelection,
  formatSignedInt,
  formatSignedThb,
  getStatusBadgeStyle,
  PortalCommentThread,
  PortalDecisionAndAuditPanel,
  PortalPinGate,
} from "./ClientPortalSections";
import { StateDiagramRenderer } from "./StateDiagramRenderer";

type DiffViewMode = "SIDE_BY_SIDE" | "OVERLAY";

export interface ClientApprovalPortalProps {
  reviewToken: string;
}

export function ClientApprovalPortal({
  reviewToken,
}: ClientApprovalPortalProps) {
  const [pkg, setPkg] = useState<ClientReviewPackage | null>(null);
  const [requiresPinGate, setRequiresPinGate] = useState(false);
  const [activePin, setActivePin] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isPinSubmitting, setIsPinSubmitting] = useState(false);
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [diffMode, setDiffMode] = useState<DiffViewMode>("SIDE_BY_SIDE");
  const [selectedTarget, setSelectedTarget] = useState<CommentTargetSelection>({
    targetType: "WORKFLOW",
  });

  const loadReviewPackage = useCallback(
    async (pin?: string) => {
      setIsLoading(true);
      setErrorBanner(null);
      try {
        const headers: HeadersInit = {};
        if (pin) {
          headers["x-stateflow-review-pin"] = pin;
        }
        const res = await fetch(
          `/api/stateflow/reviews/${encodeURIComponent(reviewToken)}`,
          {
            method: "GET",
            headers,
            cache: "no-store",
          },
        );
        const body = (await res.json()) as {
          ok?: boolean;
          requiresPin?: boolean;
          package?: ClientReviewPackage;
          detail?: string;
        };

        if (!res.ok) {
          setErrorBanner(
            body.detail ?? `Unable to load review package (${res.status}).`,
          );
          setPkg(null);
          return;
        }

        if (body.requiresPin && !body.package?.baseline) {
          setRequiresPinGate(true);
          setPkg(body.package ?? null);
          return;
        }

        if (body.package) {
          setRequiresPinGate(false);
          setPkg(body.package);
        }
      } catch {
        setErrorBanner("Network error while loading Change-Order review.");
      } finally {
        setIsLoading(false);
      }
    },
    [reviewToken],
  );

  useEffect(() => {
    void loadReviewPackage();
  }, [loadReviewPackage]);

  const handleUnlockPin = async (pin: string) => {
    setIsPinSubmitting(true);
    setPinError(null);
    try {
      const res = await fetch(
        `/api/stateflow/reviews/${encodeURIComponent(reviewToken)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "VERIFY_PIN", pin }),
        },
      );
      const body = (await res.json()) as { ok?: boolean; detail?: string };
      if (!res.ok) {
        setPinError(body.detail ?? "Invalid client passcode.");
        return;
      }
      setActivePin(pin);
      await loadReviewPackage(pin);
    } catch {
      setPinError("Unable to verify PIN right now. Please retry.");
    } finally {
      setIsPinSubmitting(false);
    }
  };

  const preset = useMemo(() => {
    const slug = pkg?.presetId ?? "ecommerce";
    return WORKFLOW_PRESETS[slug] ?? WORKFLOW_PRESETS.ecommerce;
  }, [pkg?.presetId]);

  const proposedMetrics = useMemo(() => {
    if (!pkg?.proposedNodes || !pkg?.proposedEdges) return null;
    return calculateComplexityMetrics(
      pkg.proposedNodes,
      pkg.proposedEdges,
      preset.quotaLimit,
      preset.baseCost,
    );
  }, [
    pkg?.proposedNodes,
    pkg?.proposedEdges,
    preset.quotaLimit,
    preset.baseCost,
  ]);

  const sowDiff = useMemo(() => {
    if (!pkg?.baseline || !pkg?.proposedNodes || !proposedMetrics) return null;
    if (pkg.diff) return pkg.diff;
    return computeSowDiff(
      pkg.baseline,
      pkg.proposedNodes,
      pkg.proposedEdges,
      proposedMetrics,
    );
  }, [pkg, proposedMetrics]);

  const commentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of pkg?.comments ?? []) {
      if (c.targetId) {
        counts[c.targetId] = (counts[c.targetId] ?? 0) + 1;
      }
    }
    return counts;
  }, [pkg?.comments]);

  const handleSubmitComment = async (input: {
    authorName: string;
    message: string;
  }): Promise<boolean> => {
    setIsActionSubmitting(true);
    setErrorBanner(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (activePin) {
        headers["x-stateflow-review-pin"] = activePin;
      }
      const res = await fetch(
        `/api/stateflow/reviews/${encodeURIComponent(reviewToken)}`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "ADD_COMMENT",
            targetType: selectedTarget.targetType,
            targetId: selectedTarget.targetId,
            targetLabel: selectedTarget.targetLabel,
            authorName: input.authorName,
            authorRole: "CLIENT",
            message: input.message,
            pin: activePin,
          }),
        },
      );
      const body = (await res.json()) as {
        ok?: boolean;
        comment?: NonNullable<ClientReviewPackage["comments"]>[number];
        detail?: string;
      };
      if (!res.ok || !body.comment) {
        setErrorBanner(body.detail ?? "Unable to post comment.");
        return false;
      }
      await loadReviewPackage(activePin);
      return true;
    } catch {
      setErrorBanner("Failed to post comment.");
      return false;
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleSubmitDecision = async (input: {
    decision: ClientDecisionType;
    signerName: string;
    note?: string;
  }) => {
    setIsActionSubmitting(true);
    setErrorBanner(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (activePin) {
        headers["x-stateflow-review-pin"] = activePin;
      }
      const res = await fetch(
        `/api/stateflow/reviews/${encodeURIComponent(reviewToken)}`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "SUBMIT_DECISION",
            decision: input.decision,
            signerName: input.signerName,
            note: input.note,
            pin: activePin,
          }),
        },
      );
      const body = (await res.json()) as {
        ok?: boolean;
        package?: ClientReviewPackage;
        detail?: string;
      };
      if (!res.ok || !body.package) {
        setErrorBanner(body.detail ?? "Unable to record decision.");
        return;
      }
      setPkg(body.package);
    } catch {
      setErrorBanner("Network error while submitting decision.");
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleDownloadQuotation = () => {
    if (!pkg?.baseline || !pkg.changeOrder) return;
    const md = generateChangeOrderQuotationMarkdown(
      preset,
      pkg.changeOrder,
      pkg.baseline,
      {
        currentNodes: pkg.proposedNodes,
        currentEdges: pkg.proposedEdges,
        currentMetrics: proposedMetrics ?? undefined,
        diff: sowDiff ?? undefined,
        reviewPackage: pkg,
      },
    );
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${pkg.changeOrder.changeOrderNumber}-${pkg.presetId}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCompliancePack = async () => {
    if (!pkg?.baseline || !pkg.changeOrder) return;
    const filename = `${pkg.changeOrder.changeOrderNumber}-${pkg.presetId}-compliance.md`;
    const requirements =
      pkg.baseline.businessRequirements ?? preset.businessRequirements ?? [];
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (activePin) {
        headers["x-stateflow-review-pin"] = activePin;
      }
      const res = await fetch("/api/stateflow/compliance", {
        method: "POST",
        headers,
        body: JSON.stringify({
          workflowId: pkg.workflowId,
          presetId: pkg.presetId,
          workspaceId: pkg.workspaceId,
          nodes: pkg.proposedNodes,
          edges: pkg.proposedEdges,
          businessRequirements: requirements,
          baseline: pkg.baseline,
          changeOrders: [pkg.changeOrder],
          reviewToken: pkg.reviewToken,
          auditEvents: pkg.auditEvents,
          auditorName: pkg.clientSignatureName ?? "Client Stakeholder",
          format: "markdown",
        }),
      });
      if (res.ok) {
        const md = await res.text();
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
        await loadReviewPackage(activePin);
        return;
      }
    } catch {
      // Fail-open local export below
    }

    const pack = buildComplianceEvidencePack({
      workflowId: pkg.workflowId,
      preset,
      workspaceId: pkg.workspaceId,
      nodes: pkg.proposedNodes,
      edges: pkg.proposedEdges,
      businessRequirements: requirements,
      baseline: pkg.baseline,
      changeOrders: [pkg.changeOrder],
      auditEvents: pkg.auditEvents,
      auditorName: pkg.clientSignatureName ?? "Client Stakeholder",
    });
    const blob = new Blob([formatCompliancePackMarkdown(pack)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading && !pkg && !requiresPinGate) {
    return (
      <div className="dark min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-6 text-sm">
        Loading Client Change-Order Review Portal...
      </div>
    );
  }

  if (requiresPinGate) {
    return (
      <div className="dark">
        <PortalPinGate
          reviewToken={reviewToken}
          isSubmitting={isPinSubmitting}
          errorMessage={pinError}
          onUnlock={handleUnlockPin}
        />
      </div>
    );
  }

  if (!pkg || !pkg.baseline || !pkg.changeOrder) {
    return (
      <div className="dark min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div
          data-testid="portal-not-found"
          className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-slate-900 p-6 space-y-4 text-center"
        >
          <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">
            Review Package Unavailable
          </h1>
          <p className="text-xs text-slate-300">
            {errorBanner ??
              "This review link is invalid or has not been published yet."}
          </p>
          <Link
            href="/projects/stateflow-ai/ecommerce"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open StateFlow AI Studio</span>
          </Link>
        </div>
      </div>
    );
  }

  const badge = getStatusBadgeStyle(pkg.status);
  const co = pkg.changeOrder;
  const baseline = pkg.baseline;

  return (
    <div className="dark min-h-screen bg-slate-950 text-slate-100 pb-12">
      {/* Executive Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-20 print:static">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-indigo-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                Client Approval Portal
              </span>
              <span
                data-testid="portal-co-number"
                className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/40 font-mono text-xs font-bold text-indigo-200"
              >
                {co.changeOrderNumber}
              </span>
              <span
                data-testid="portal-status-badge"
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              {preset.name} — Baseline v{baseline.baselineVersion} Change Review
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              data-testid="portal-export-md-btn"
              onClick={handleDownloadQuotation}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CO (.md)</span>
            </button>
            <button
              type="button"
              data-testid="portal-export-compliance-btn"
              onClick={() => void handleExportCompliancePack()}
              className="px-3 py-1.5 rounded-xl bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-xs font-medium text-emerald-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Compliance Pack (.md)</span>
            </button>
            <button
              type="button"
              data-testid="portal-print-btn"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>
            <Link
              href={`/projects/stateflow-ai/${pkg.presetId}`}
              className="px-3 py-1.5 rounded-xl bg-indigo-950 hover:bg-indigo-900 border border-indigo-700/60 text-xs font-medium text-indigo-200 flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Studio</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {errorBanner && (
          <div
            data-testid="portal-error-banner"
            className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Executive KPI Summary + Business Justification */}
        <section className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
            <p className="text-[11px] uppercase tracking-wide text-slate-400">
              Commercial Impact
            </p>
            <p
              data-testid="portal-cost-delta"
              className="text-xl font-bold font-mono text-amber-300"
            >
              {formatSignedThb(co.deltaCostThb)}
            </p>
            <p className="text-[11px] text-slate-400 font-mono">
              Baseline: {baseline.baseCostThb.toLocaleString()} THB &rarr;{" "}
              {(baseline.baseCostThb + co.deltaCostThb).toLocaleString()} THB
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
            <p className="text-[11px] uppercase tracking-wide text-slate-400">
              Topology Delta
            </p>
            <p className="text-lg font-bold font-mono text-cyan-300">
              {formatSignedInt(co.deltaNodes)} States /{" "}
              {formatSignedInt(co.deltaEdges)} Edges
            </p>
            <p className="text-[11px] text-slate-400 font-mono">
              Complexity: {formatSignedInt(co.deltaPoints)} pts (Cyclomatic{" "}
              {formatSignedInt(co.cyclomaticDelta)})
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
            <p className="text-[11px] uppercase tracking-wide text-slate-400">
              QA Blast Radius
            </p>
            <p className="text-lg font-bold font-mono text-emerald-300">
              {formatSignedInt(co.testPathsDelta)} Test Paths
            </p>
            <p className="text-[11px] text-slate-400">
              Requested by {co.requestedBy}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
            <p className="text-[11px] uppercase tracking-wide text-slate-400">
              Business Justification
            </p>
            <p className="text-xs text-slate-200 leading-relaxed line-clamp-3">
              {co.businessJustification}
            </p>
          </div>
        </section>

        {/* Diff View Toolbar & Visual Comparison */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white">
                Visual Scope Comparison (Baseline v{baseline.baselineVersion}{" "}
                vs. {co.changeOrderNumber})
              </h2>
              <p className="text-[11px] text-slate-400">
                Inspect structural graph modifications or click any state/edge
                on the Proposed canvas to anchor a review comment.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-1 print:hidden">
              <button
                type="button"
                data-testid="portal-mode-side-by-side"
                onClick={() => setDiffMode("SIDE_BY_SIDE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                  diffMode === "SIDE_BY_SIDE"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Side-by-Side Diff</span>
              </button>
              <button
                type="button"
                data-testid="portal-mode-overlay"
                onClick={() => setDiffMode("OVERLAY")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                  diffMode === "OVERLAY"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Unified Overlay Diff</span>
              </button>
            </div>
          </div>

          {diffMode === "SIDE_BY_SIDE" ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div
                data-testid="portal-baseline-canvas"
                className="rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden flex flex-col"
              >
                <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    Original SOW Baseline v{baseline.baselineVersion}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {baseline.baseNodeCount} states / {baseline.baseEdgeCount}{" "}
                    edges
                  </span>
                </div>
                <div className="h-[360px] sm:h-[420px] bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
                  <StateDiagramRenderer
                    readOnly
                    testIdPrefix="portal-baseline-"
                    nodes={baseline.nodes}
                    edges={baseline.edges}
                  />
                </div>
              </div>

              <div
                data-testid="portal-proposed-canvas"
                className="rounded-xl border border-indigo-500/40 bg-slate-950/90 overflow-hidden flex flex-col"
              >
                <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-indigo-200">
                    Proposed Scope ({co.changeOrderNumber})
                  </span>
                  <span className="font-mono text-[11px] text-amber-300">
                    +{sowDiff?.addedNodeIds.length ?? 0} new / ~
                    {sowDiff?.modifiedNodeIds.length ?? 0} mod / -
                    {sowDiff?.removedNodeIds.length ?? 0} removed
                  </span>
                </div>
                <div className="h-[360px] sm:h-[420px] bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
                  <StateDiagramRenderer
                    readOnly
                    showDiffOverlay
                    testIdPrefix="portal-proposed-"
                    nodes={pkg.proposedNodes}
                    edges={pkg.proposedEdges}
                    sowDiff={sowDiff}
                    baselineNodes={baseline.nodes}
                    commentTargetId={selectedTarget.targetId ?? null}
                    commentCounts={commentCounts}
                    onNodeClick={(node) =>
                      setSelectedTarget({
                        targetType: "NODE",
                        targetId: node.id,
                        targetLabel: `${node.label} (${node.id})`,
                      })
                    }
                    onEdgeClick={(edge) =>
                      setSelectedTarget({
                        targetType: "EDGE",
                        targetId: edge.id,
                        targetLabel: `${edge.label} (${edge.from} -> ${edge.to})`,
                      })
                    }
                  />
                </div>
              </div>
            </div>
          ) : (
            <div
              data-testid="portal-overlay-canvas"
              className="rounded-xl border border-indigo-500/40 bg-slate-950/90 overflow-hidden flex flex-col"
            >
              <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-indigo-200">
                  Unified Overlay Diff — {co.changeOrderNumber}
                </span>
                <span className="font-mono text-[11px] text-amber-300">
                  Green = Added, Amber = Modified, Dashed Rose = Removed
                </span>
              </div>
              <div className="h-[420px] sm:h-[460px] bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
                <StateDiagramRenderer
                  readOnly
                  showDiffOverlay
                  testIdPrefix="portal-proposed-"
                  nodes={pkg.proposedNodes}
                  edges={pkg.proposedEdges}
                  sowDiff={sowDiff}
                  baselineNodes={baseline.nodes}
                  commentTargetId={selectedTarget.targetId ?? null}
                  commentCounts={commentCounts}
                  onNodeClick={(node) =>
                    setSelectedTarget({
                      targetType: "NODE",
                      targetId: node.id,
                      targetLabel: `${node.label} (${node.id})`,
                    })
                  }
                  onEdgeClick={(edge) =>
                    setSelectedTarget({
                      targetType: "EDGE",
                      targetId: edge.id,
                      targetLabel: `${edge.label} (${edge.from} -> ${edge.to})`,
                    })
                  }
                />
              </div>
            </div>
          )}
        </section>

        {/* Bottom Interactive Grid: Comments (Left) & Sign-off + Audit Chain (Right) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <PortalCommentThread
            comments={pkg.comments ?? []}
            selectedTarget={selectedTarget}
            isSubmitting={isActionSubmitting}
            onClearTarget={() => setSelectedTarget({ targetType: "WORKFLOW" })}
            onSubmitComment={handleSubmitComment}
          />
          <PortalDecisionAndAuditPanel
            pkg={pkg}
            isSubmitting={isActionSubmitting}
            onSubmitDecision={handleSubmitDecision}
          />
        </section>
      </main>
    </div>
  );
}
