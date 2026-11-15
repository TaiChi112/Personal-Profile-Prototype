"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Tabs } from "@/app/components/primitives";
import {
  buildComplianceEvidencePack,
  formatCompliancePackMarkdown,
  formatTraceabilityMatrixCsv,
  type TraceabilityMatrixRow,
} from "../engine/complianceEngine";
import type { ApprovalAuditEvent } from "../engine/sowDiffEngine";
import type {
  BusinessRequirementItem,
  ChangeOrderDraftItem,
  SowBaselineSnapshot,
  StateEdge,
  StateNode,
  WorkflowPreset,
} from "../engine/types";

type TraceabilityFilter = "ALL" | "HITL" | "RISKS";

export interface ComplianceEvidencePanelProps {
  preset: WorkflowPreset;
  nodes: StateNode[];
  edges: StateEdge[];
  requirements: BusinessRequirementItem[];
  baseline: SowBaselineSnapshot | null;
  changeOrders: ChangeOrderDraftItem[];
  onSelectTransition?: (edgeId: string, targetNodeId: string) => void;
  onDownloadFile: (filename: string, content: string, mimeType: string) => void;
}

export function ComplianceEvidencePanel({
  preset,
  nodes,
  edges,
  requirements,
  baseline,
  changeOrders,
  onSelectTransition,
  onDownloadFile,
}: ComplianceEvidencePanelProps) {
  const [filter, setFilter] = useState<TraceabilityFilter>("ALL");
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const reviewToken = useMemo(
    () =>
      changeOrders.find((c) => Boolean(c.clientReviewToken))?.clientReviewToken,
    [changeOrders],
  );

  const previewPack = useMemo(
    () =>
      buildComplianceEvidencePack({
        workflowId: preset.workflowSlug,
        preset,
        workspaceId: "default-workspace",
        nodes,
        edges,
        businessRequirements: requirements,
        baseline: baseline ?? undefined,
        changeOrders: changeOrders as unknown as Parameters<
          typeof buildComplianceEvidencePack
        >[0]["changeOrders"],
        auditEvents: [] as ApprovalAuditEvent[],
        auditorName: "Studio Compliance Lead",
      }),
    [preset, nodes, edges, requirements, baseline, changeOrders],
  );

  const filteredRows = useMemo<TraceabilityMatrixRow[]>(() => {
    if (filter === "HITL") {
      return previewPack.traceabilityMatrix.filter(
        (r) =>
          r.controlMode === "HITL_APPROVAL" || r.controlMode === "HYBRID_GUARD",
      );
    }
    if (filter === "RISKS") {
      return previewPack.traceabilityMatrix.filter(
        (r) => r.riskFlags.length > 0,
      );
    }
    return previewPack.traceabilityMatrix;
  }, [filter, previewPack.traceabilityMatrix]);

  const handleExport = async (format: "json" | "markdown" | "csv") => {
    setIsExporting(format);
    setExportStatus(null);
    const filename =
      format === "json"
        ? `${preset.workflowSlug}.compliance.json`
        : format === "markdown"
          ? `${preset.workflowSlug}-compliance.md`
          : `${preset.workflowSlug}-traceability.csv`;
    const mimeType =
      format === "json"
        ? "application/json;charset=utf-8"
        : format === "csv"
          ? "text/csv;charset=utf-8"
          : "text/markdown;charset=utf-8";

    try {
      const res = await fetch("/api/stateflow/compliance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId: preset.workflowSlug,
          presetId: preset.id,
          workspaceId: "default-workspace",
          nodes,
          edges,
          businessRequirements: requirements,
          baseline: baseline ?? undefined,
          changeOrders,
          reviewToken,
          auditorName: "Studio Compliance Lead",
          format,
        }),
      });

      if (res.ok) {
        if (format === "json") {
          const jsonBody = (await res.json()) as { pack?: unknown };
          onDownloadFile(
            filename,
            JSON.stringify(jsonBody.pack ?? previewPack, null, 2),
            mimeType,
          );
        } else {
          const textBody = await res.text();
          onDownloadFile(filename, textBody, mimeType);
        }
        setExportStatus(
          `Exported ${filename} (Manifest ${previewPack.manifestSha256.slice(0, 10)}...)`,
        );
        return;
      }
    } catch {
      // Fail-open to local deterministic generator below
    } finally {
      setIsExporting(null);
    }

    const fallbackContent =
      format === "json"
        ? JSON.stringify(previewPack, null, 2)
        : format === "markdown"
          ? formatCompliancePackMarkdown(previewPack)
          : formatTraceabilityMatrixCsv(previewPack);
    onDownloadFile(filename, fallbackContent, mimeType);
    setExportStatus(`Exported offline bundle: ${filename}`);
  };

  return (
    <div data-testid="compliance-evidence-panel" className="space-y-3">
      {/* Compliance Readiness Banner */}
      <Card tone="accent" className="p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-200">
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
            <span>Compliance Evidence Pack</span>
          </div>
          <Badge variant="success">
            MBT {previewPack.coverage.mbtCoveragePercent}%
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <Card tone="subtle" className="px-2.5 py-1.5">
            <div className="text-slate-400 text-[10px]">BR Traceability</div>
            <div
              data-testid="compliance-br-coverage"
              className="font-mono font-bold text-cyan-300"
            >
              {previewPack.coverage.mappedTransitions}/
              {previewPack.coverage.totalTransitions} (
              {previewPack.coverage.brCoveragePercent}%)
            </div>
          </Card>
          <Card tone="subtle" className="px-2.5 py-1.5">
            <div className="text-slate-400 text-[10px]">Guard Coverage</div>
            <div
              data-testid="compliance-guard-coverage"
              className="font-mono font-bold text-emerald-300"
            >
              {previewPack.coverage.guardedTransitions}/
              {previewPack.coverage.totalTransitions} (
              {previewPack.coverage.guardCoveragePercent}%)
            </div>
          </Card>
          <Card tone="subtle" className="px-2.5 py-1.5">
            <div className="text-slate-400 text-[10px]">HITL Checkpoints</div>
            <div
              data-testid="compliance-hitl-count"
              className="font-mono font-bold text-amber-300"
            >
              {previewPack.coverage.hitlCheckpointCount} HITL /{" "}
              {previewPack.coverage.hybridGuardCount} Hybrid
            </div>
          </Card>
          <Card tone="subtle" className="px-2.5 py-1.5">
            <div className="text-slate-400 text-[10px]">Orphan Risks</div>
            <div
              data-testid="compliance-orphan-count"
              className={`font-mono font-bold ${
                previewPack.coverage.orphanEdgeIds.length > 0
                  ? "text-rose-300"
                  : "text-emerald-300"
              }`}
            >
              {previewPack.coverage.orphanEdgeIds.length} Unmapped
            </div>
          </Card>
        </div>

        {/* One-Click Exports */}
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <Button
            variant="primary"
            size="xs"
            disabled={isExporting !== null}
            data-testid="compliance-export-json-btn"
            onClick={() => handleExport("json")}
          >
            <Download className="w-3 h-3" />
            <span>.compliance.json</span>
          </Button>
          <Button
            variant="secondary"
            size="xs"
            disabled={isExporting !== null}
            data-testid="compliance-export-md-btn"
            onClick={() => handleExport("markdown")}
          >
            <FileText className="w-3 h-3" />
            <span>Audit (.md)</span>
          </Button>
          <Button
            variant="secondary"
            size="xs"
            disabled={isExporting !== null}
            data-testid="compliance-export-csv-btn"
            onClick={() => handleExport("csv")}
          >
            <FileSpreadsheet className="w-3 h-3" />
            <span>Matrix (.csv)</span>
          </Button>
        </div>

        {exportStatus && (
          <p
            data-testid="compliance-export-status"
            className="text-[10px] font-mono text-emerald-300 flex items-center gap-1"
          >
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span className="truncate">{exportStatus}</span>
          </p>
        )}
      </Card>

      {/* Filter Bar */}
      <Tabs
        ariaLabel="Traceability matrix filter"
        value={filter}
        onChange={setFilter}
        options={[
          {
            id: "ALL",
            label: `All (${previewPack.traceabilityMatrix.length})`,
            testId: "compliance-filter-all",
          },
          {
            id: "HITL",
            label: `HITL / Hybrid (${previewPack.hitlCheckpoints.length})`,
            testId: "compliance-filter-hitl",
          },
          {
            id: "RISKS",
            label: `Risks (${previewPack.traceabilityMatrix.filter((r) => r.riskFlags.length > 0).length})`,
            testId: "compliance-filter-risks",
          },
        ]}
      />

      {/* Traceability Matrix Rows */}
      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {filteredRows.map((row) => (
          <button
            key={row.edgeId}
            type="button"
            data-testid={`compliance-row-${row.edgeId}`}
            onClick={() => onSelectTransition?.(row.edgeId, row.toNodeId)}
            className="w-full text-left p-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 space-y-1.5 cursor-pointer transition"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold text-white truncate">
                {row.edgeId}: {row.fromNodeId} &rarr; {row.toNodeId}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono shrink-0 ${
                  row.controlMode === "HITL_APPROVAL"
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : row.controlMode === "HYBRID_GUARD"
                      ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                      : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                }`}
              >
                {row.controlMode}
              </span>
            </div>

            <div className="text-[11px] text-slate-300 truncate">
              {row.transitionLabel}
            </div>

            <div className="flex flex-wrap items-center gap-1 text-[10px]">
              {row.brCodes.length > 0 ? (
                row.brCodes.map((code) => (
                  <span
                    key={code}
                    className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-mono"
                  >
                    {code}
                  </span>
                ))
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono inline-flex items-center gap-1">
                  <AlertTriangle className="w-2.5 h-2.5" />
                  UNMAPPED_TO_BR
                </span>
              )}
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono truncate max-w-full">
                Guard: {row.guardCondition}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
