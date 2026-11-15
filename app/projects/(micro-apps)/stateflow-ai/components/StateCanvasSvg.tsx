"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  Lightbulb,
  Maximize2,
  PanelLeftClose,
  PanelRightClose,
  PanelTopClose,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { filterGraphByRequirement } from "../engine/bundleEngine";
import { calculateComplexityMetrics } from "../engine/complexityEngine";
import { computeSowDiff } from "../engine/sowDiffEngine";
import { WORKFLOW_PRESETS } from "../store/presets";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";
import { StateDiagramRenderer } from "./StateDiagramRenderer";

export function StateCanvasSvg() {
  const state = useStateFlowStore();
  const preset = WORKFLOW_PRESETS[state.presetId];
  const { nodes, edges } = useMemo(
    () => composeGraph(state),
    [
      state.presetId,
      state.activeAddons,
      state.baseNodes,
      state.baseEdges,
      state.customNodes,
      state.customEdges,
    ],
  );

  const metrics = useMemo(
    () =>
      calculateComplexityMetrics(
        nodes,
        edges,
        preset.quotaLimit,
        preset.baseCost,
      ),
    [nodes, edges, preset.quotaLimit, preset.baseCost],
  );

  const sowDiff = useMemo(() => {
    if (!state.activeSowBaseline) return null;
    return computeSowDiff(state.activeSowBaseline, nodes, edges, metrics);
  }, [state.activeSowBaseline, nodes, edges, metrics]);

  const showDiffOverlay = Boolean(state.isDiffHighlightEnabled && sowDiff);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);

  // Simulation playback timer
  useEffect(() => {
    if (!state.simMode || state.simMode === "mining") return;
    const timer = setInterval(() => {
      useStateFlowStore.getState().stepSimulation();
    }, 1100);
    return () => clearInterval(timer);
  }, [state.simMode]);

  // Unified pointer move / up listeners supporting mouse + mobile touch drag
  useEffect(() => {
    if (!draggingNodeId) return;

    const handlePointerMove = (e: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;

      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const cursorPt = pt.matrixTransform(ctm.inverse());
      state.moveNode(draggingNodeId, cursorPt.x, cursorPt.y);
    };

    const handlePointerUp = () => {
      setDraggingNodeId(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggingNodeId, state.moveNode]);

  const filteredGraph = useMemo(
    () =>
      filterGraphByRequirement(
        nodes,
        edges,
        state.requirements,
        state.selectedRequirementId,
        state.requirementFilterMode,
      ),
    [
      nodes,
      edges,
      state.requirements,
      state.selectedRequirementId,
      state.requirementFilterMode,
    ],
  );

  const isMiningMode = state.simMode === "mining";

  const getSimBannerText = () => {
    switch (state.simMode) {
      case "mining":
        return "Live Process Mining: แสดงความน่าจะเป็น (% Traffic) ที่ไหลผ่านแต่ละ State จริง";
      case "best":
        return "Simulating Best Case (Happy Path) under Engineer State Constraints...";
      case "worst":
        return "Simulating Worst Case (Fallback Loops & State Retries)...";
      case "leapfrog":
        return "Simulating Leapfrog Bypass Guard Conditions...";
      default:
        return "";
    }
  };

  return (
    <main className="flex-1 flex flex-col bg-slate-950 relative overflow-hidden min-h-[540px] lg:min-h-[calc(100vh-11rem)] h-full">
      {/* Floating Simulation Status Banner */}
      {state.simMode && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/95 border border-indigo-500/50 px-4 py-2 rounded-full shadow-2xl flex items-center gap-3 max-w-[90%]">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-ping shrink-0" />
          <span className="text-xs font-medium text-indigo-200 truncate">
            {getSimBannerText()}
          </span>
        </div>
      )}

      {/* Floating Scope Drift Alert Banner */}
      {state.activeSowBaseline && sowDiff && sowDiff.hasDrift && (
        <div
          data-testid="scope-drift-alert-pill"
          className={`absolute ${state.simMode ? "top-24" : "top-16"} left-1/2 -translate-x-1/2 z-30 bg-amber-950/90 border border-amber-500/60 shadow-xl px-4 py-2 rounded-full flex items-center gap-3 backdrop-blur max-w-[90%]`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping shrink-0" />
          <span
            data-testid="scope-drift-pill"
            className="text-xs font-semibold text-amber-200 truncate"
          >
            Scope Drift: {sowDiff.deltaNodes >= 0 ? "+" : ""}
            {sowDiff.deltaNodes} States, {sowDiff.deltaEdges >= 0 ? "+" : ""}
            {sowDiff.deltaEdges} Edges ({sowDiff.deltaCostThb >= 0 ? "+" : ""}
            {sowDiff.deltaCostThb.toLocaleString()} THB)
          </span>
          <button
            type="button"
            data-testid="inspect-delta-btn"
            onClick={() => {
              state.setRole("client");
              if (!state.panelVisibility.rightSidebar) {
                state.toggleCanvasPanel("rightSidebar");
              }
              state.setMobileTab("inspect");
            }}
            className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 hover:bg-amber-400 transition cursor-pointer shrink-0"
          >
            Inspect Delta
          </button>
        </div>
      )}

      {/* Floating Graph Metrics Bar */}
      <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-2 pointer-events-none">
        <div className="bg-slate-900/85 backdrop-blur border border-slate-800 px-3 py-1.5 rounded-xl">
          <div className="text-[10px] text-slate-400">จำนวน States (Nodes)</div>
          <div className="text-sm font-bold font-mono text-white">
            {metrics.nodeCount}
          </div>
        </div>
        <div className="bg-slate-900/85 backdrop-blur border border-slate-800 px-3 py-1.5 rounded-xl">
          <div className="text-[10px] text-slate-400">
            เส้นเชื่อมเงื่อนไข (Edges)
          </div>
          <div className="text-sm font-bold font-mono text-indigo-400">
            {metrics.edgeCount}
          </div>
        </div>
        <div className="bg-slate-900/85 backdrop-blur border border-slate-800 px-3 py-1.5 rounded-xl">
          <div className="text-[10px] text-slate-400">
            Cyclomatic Complexity
          </div>
          <div className="text-sm font-bold font-mono text-amber-400">
            {metrics.cyclomatic}
          </div>
        </div>
        <div className="bg-slate-900/85 backdrop-blur border border-slate-800 px-3 py-1.5 rounded-xl">
          <div className="text-[10px] text-slate-400">
            Possible Test Paths (N x N)
          </div>
          <div className="text-sm font-bold font-mono text-rose-400">
            {metrics.possiblePaths} รูปแบบ
          </div>
        </div>
      </div>

      {/* Top-Right Canvas Panel Toggles & Active Requirement Scope Badge */}
      <div className="absolute top-4 right-3 sm:right-4 z-10 flex flex-wrap items-center justify-end gap-1.5">
        <div
          data-testid="canvas-active-requirement-pill"
          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium flex items-center gap-1.5 backdrop-blur ${
            filteredGraph.isFiltered
              ? "bg-indigo-950/90 border-indigo-500/50 text-indigo-200"
              : "bg-slate-900/85 border-slate-800 text-slate-300"
          }`}
        >
          <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate max-w-[180px] sm:max-w-[260px]">
            {filteredGraph.activeRequirement
              ? `${filteredGraph.activeRequirement.code}: ${filteredGraph.activeRequirement.title}`
              : "Scope: All Requirements (Full Workflow)"}
          </span>
          {filteredGraph.isFiltered && (
            <button
              type="button"
              data-testid="canvas-reset-req-filter"
              onClick={() => state.setSelectedRequirement("ALL")}
              className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/30 hover:bg-indigo-500/50 text-white cursor-pointer"
            >
              Show All
            </button>
          )}
        </div>

        {state.activeSowBaseline && (
          <button
            type="button"
            data-testid="toggle-diff-overlay-btn"
            onClick={() => state.toggleDiffHighlight()}
            title="Toggle visual baseline diff overlays (+NEW, MOD, REMOVED)"
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium flex items-center gap-1.5 backdrop-blur cursor-pointer transition ${
              state.isDiffHighlightEnabled
                ? "bg-emerald-950/90 border-emerald-500/50 text-emerald-200"
                : "bg-slate-900/85 border-slate-800 text-slate-400"
            }`}
          >
            <span
              data-testid="toggle-diff-overlay"
              className={`w-2 h-2 rounded-full ${
                state.isDiffHighlightEnabled ? "bg-emerald-400" : "bg-slate-500"
              }`}
            />
            <span>
              Diff Overlay: {state.isDiffHighlightEnabled ? "ON" : "OFF"}
            </span>
          </button>
        )}

        <div className="hidden lg:flex items-center gap-1 bg-slate-900/90 backdrop-blur border border-slate-700 rounded-xl p-1 shadow-lg">
          <button
            type="button"
            data-testid="toggle-left-panel"
            onClick={() => state.toggleCanvasPanel("leftSidebar")}
            title="Toggle Orchestrator Control Drawer"
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
              state.panelVisibility.leftSidebar
                ? "bg-indigo-600/30 text-indigo-200 border border-indigo-500/40"
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
            <span>Orchestrator</span>
          </button>
          <button
            type="button"
            data-testid="toggle-req-bar"
            onClick={() => state.toggleCanvasPanel("requirementBar")}
            title="Toggle Business Requirements Strip"
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
              state.panelVisibility.requirementBar
                ? "bg-indigo-600/30 text-indigo-200 border border-indigo-500/40"
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
          >
            <PanelTopClose className="w-3.5 h-3.5" />
            <span>Req Strip</span>
          </button>
          <button
            type="button"
            data-testid="toggle-right-panel"
            onClick={() => state.toggleCanvasPanel("rightSidebar")}
            title="Toggle Inspector Drawer"
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
              state.panelVisibility.rightSidebar
                ? "bg-indigo-600/30 text-indigo-200 border border-indigo-500/40"
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
          >
            <PanelRightClose className="w-3.5 h-3.5" />
            <span>Inspector</span>
          </button>
          <button
            type="button"
            data-testid="toggle-focus-canvas"
            onClick={() => state.toggleCanvasPanel("focus_all")}
            title="เปิด/ปิด Focus Fullscreen Canvas"
            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 transition cursor-pointer"
          >
            Focus Canvas
          </button>
        </div>
      </div>

      {/* Interactive Hint */}
      <div className="absolute bottom-3 left-4 z-10 text-[11px] text-slate-400 pointer-events-none flex items-center gap-1.5 bg-slate-950/80 px-2.5 py-1 rounded-lg border border-slate-800/80">
        <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>
          เคล็ดลับ: คลิกแล้วลาก (Drag) กล่อง State เพื่อจัดระเบียบ หรือคลิกที่ State เพื่อดู
          Data Flow เข้า-ออก
        </span>
      </div>

      {/* Canvas Zoom Controls (Browser + Touch Safe >= 44px on Mobile) */}
      <div className="absolute bottom-3 right-3 sm:right-4 z-10 flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 rounded-xl p-1 shadow-lg">
        <button
          type="button"
          data-testid="canvas-zoom-out"
          aria-label="Zoom out diagram"
          onClick={() =>
            setZoomScale((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))
          }
          className="min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="text-[11px] font-mono text-slate-300 px-1.5 select-none">
          {Math.round(zoomScale * 100)}%
        </span>
        <button
          type="button"
          data-testid="canvas-zoom-in"
          aria-label="Zoom in diagram"
          onClick={() =>
            setZoomScale((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))
          }
          className="min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          data-testid="canvas-zoom-reset"
          aria-label="Reset diagram zoom"
          onClick={() => setZoomScale(1)}
          className="min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* SVG Graph Canvas */}
      <div className="flex-1 w-full h-full relative overflow-hidden bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
        <StateDiagramRenderer
          svgRef={svgRef}
          nodes={filteredGraph.visibleNodes}
          edges={filteredGraph.visibleEdges}
          sowDiff={sowDiff}
          baselineNodes={state.activeSowBaseline?.nodes}
          showDiffOverlay={showDiffOverlay}
          selectedNodeId={state.selectedNodeId}
          highlightedNodeId={state.highlightedNodeId}
          highlightedEdgeIds={state.highlightedEdgeIds}
          isMiningMode={isMiningMode}
          isFiltered={filteredGraph.isFiltered}
          activeNodeIdSet={filteredGraph.activeNodeIdSet}
          activeEdgeIdSet={filteredGraph.activeEdgeIdSet}
          zoomScale={zoomScale}
          onNodeClick={(node) => state.selectNode(node.id)}
          onNodePointerDown={(node, e) => {
            try {
              (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            } catch {}
            setDraggingNodeId(node.id);
          }}
          onNodePointerUp={(node, e) => {
            try {
              (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
            } catch {}
          }}
        />
      </div>
    </main>
  );
}
