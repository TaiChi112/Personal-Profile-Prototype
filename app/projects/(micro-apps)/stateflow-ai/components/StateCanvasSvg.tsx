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
import type { EdgeType, StateNode } from "../engine/types";
import { WORKFLOW_PRESETS } from "../store/presets";
import { composeGraph, useStateFlowStore } from "../store/useStateFlowStore";

const EDGE_COLORS: Record<EdgeType, { stroke: string; marker: string }> = {
  forward: { stroke: "#34d399", marker: "url(#arrow-forward)" },
  loop: { stroke: "#fbbf24", marker: "url(#arrow-loop)" },
  fallback: { stroke: "#f43f5e", marker: "url(#arrow-fallback)" },
  leapfrog: { stroke: "#c084fc", marker: "url(#arrow-leapfrog)" },
};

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

  const viewWidth = Math.round(1000 / zoomScale);
  const viewHeight = Math.round(620 / zoomScale);
  const viewX = Math.round((1000 - viewWidth) / 2);
  const viewY = Math.round((620 - viewHeight) / 2);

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

  const nodeMap = useMemo(() => {
    const map: Record<string, StateNode> = {};
    for (const n of filteredGraph.visibleNodes) {
      map[n.id] = n;
    }
    return map;
  }, [filteredGraph.visibleNodes]);

  const highlightedSet = useMemo(
    () => new Set(state.highlightedEdgeIds),
    [state.highlightedEdgeIds],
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
        <svg
          ref={svgRef}
          className="w-full h-full select-none touch-pan-y"
          viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <marker
              id="arrow-forward"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
            </marker>
            <marker
              id="arrow-loop"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
            </marker>
            <marker
              id="arrow-fallback"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f43f5e" />
            </marker>
            <marker
              id="arrow-leapfrog"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#c084fc" />
            </marker>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffffff" />
            </marker>
            <style>{`
              @keyframes stateflowDash {
                to { stroke-dashoffset: -40; }
              }
              .sf-edge-animated {
                stroke-dasharray: 6, 6;
                animation: stateflowDash 1s linear infinite;
              }
              @keyframes stateflowPulse {
                0%, 100% { filter: drop-shadow(0 0 8px rgba(99, 102, 241, 0.8)); }
                50% { filter: drop-shadow(0 0 2px rgba(99, 102, 241, 0.25)); }
              }
              .sf-node-pulse {
                animation: stateflowPulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
              }
            `}</style>
          </defs>

          {/* Layer 1: Edges */}
          <g>
            {filteredGraph.visibleEdges.map((edge) => {
              const s = nodeMap[edge.from];
              const t = nodeMap[edge.to];
              if (!s || !t) return null;

              const isHighlighted = highlightedSet.has(edge.id);
              const isEdgeDimmed =
                filteredGraph.isFiltered &&
                !filteredGraph.activeEdgeIdSet.has(edge.id);
              const palette = EDGE_COLORS[edge.type] || EDGE_COLORS.forward;
              const strokeColor = isHighlighted ? "#ffffff" : palette.stroke;
              const marker = isHighlighted
                ? "url(#arrow-active)"
                : palette.marker;

              let pathD = "";
              if (edge.from === edge.to) {
                const dir = s.y > 350 ? 1 : -1;
                pathD = `M ${s.x - 28} ${s.y + dir * 28} C ${s.x - 75} ${s.y + dir * 95}, ${s.x + 75} ${s.y + dir * 95}, ${s.x + 28} ${s.y + dir * 28}`;
              } else {
                const dy = t.y - s.y;
                const mx = (s.x + t.x) / 2;
                const my = (s.y + t.y) / 2;

                let curveOffset = 0;
                if (edge.type === "fallback") curveOffset = 55;
                else if (edge.type === "leapfrog") curveOffset = -110;
                else if (Math.abs(dy) > 80) curveOffset = -20;

                const cx = mx - dy * 0.18 + curveOffset * (dy === 0 ? 0 : 0.3);
                const cy = my + curveOffset;

                const angleEnd = Math.atan2(t.y - cy, t.x - cx);
                const endX = t.x - Math.cos(angleEnd) * 62;
                const endY = t.y - Math.sin(angleEnd) * 34;
                pathD = `M ${s.x} ${s.y} Q ${cx} ${cy} ${endX} ${endY}`;
              }

              return (
                <path
                  key={edge.id}
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isHighlighted ? 3.5 : isMiningMode ? 2.5 : 1.8}
                  markerEnd={marker}
                  opacity={isEdgeDimmed ? 0.18 : isHighlighted ? 1 : 0.78}
                  className={
                    isHighlighted || isMiningMode ? "sf-edge-animated" : ""
                  }
                />
              );
            })}
          </g>

          {/* Layer 2: Edge Labels */}
          <g>
            {filteredGraph.visibleEdges.map((edge) => {
              const s = nodeMap[edge.from];
              const t = nodeMap[edge.to];
              if (!s || !t) return null;

              const isHighlighted = highlightedSet.has(edge.id);
              const isEdgeDimmed =
                filteredGraph.isFiltered &&
                !filteredGraph.activeEdgeIdSet.has(edge.id);
              const palette = EDGE_COLORS[edge.type] || EDGE_COLORS.forward;
              const strokeColor = isHighlighted ? "#ffffff" : palette.stroke;

              let labelX = 0;
              let labelY = 0;

              if (edge.from === edge.to) {
                const dir = s.y > 350 ? 1 : -1;
                labelX = s.x;
                labelY = s.y + dir * 82;
              } else {
                const dy = t.y - s.y;
                const mx = (s.x + t.x) / 2;
                const my = (s.y + t.y) / 2;

                let curveOffset = 0;
                if (edge.type === "fallback") curveOffset = 55;
                else if (edge.type === "leapfrog") curveOffset = -110;
                else if (Math.abs(dy) > 80) curveOffset = -20;

                const cx = mx - dy * 0.18 + curveOffset * (dy === 0 ? 0 : 0.3);
                const cy = my + curveOffset;

                const angleEnd = Math.atan2(t.y - cy, t.x - cx);
                const endX = t.x - Math.cos(angleEnd) * 62;
                const endY = t.y - Math.sin(angleEnd) * 34;

                labelX = 0.25 * s.x + 0.5 * cx + 0.25 * endX;
                labelY = 0.25 * s.y + 0.5 * cy + 0.25 * endY;
              }

              const labelText = isMiningMode
                ? `${edge.label} (${edge.prob})`
                : edge.label;
              const rectWidth = Math.max(64, labelText.length * 6.2 + 16);

              return (
                <g
                  key={`lbl-${edge.id}`}
                  transform={`translate(${labelX}, ${labelY})`}
                  opacity={isEdgeDimmed ? 0.18 : 1}
                >
                  <rect
                    x={-rectWidth / 2}
                    y={-10}
                    width={rectWidth}
                    height={19}
                    rx={6}
                    fill={isHighlighted ? "#312e81" : "#0f172a"}
                    stroke={strokeColor}
                    strokeWidth={0.8}
                  />
                  <text
                    textAnchor="middle"
                    dy={3}
                    fill={isHighlighted ? "#ffffff" : "#cbd5e1"}
                    fontSize={10}
                  >
                    {labelText}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Layer 3: State Nodes */}
          <g>
            {filteredGraph.visibleNodes.map((node) => {
              const isSelected = node.id === state.selectedNodeId;
              const isSimActive = node.id === state.highlightedNodeId;
              const isNodeDimmed =
                filteredGraph.isFiltered &&
                !filteredGraph.activeNodeIdSet.has(node.id);

              const fill = isSimActive
                ? "#312e81"
                : node.isAddon
                  ? "#1e1b4b"
                  : "#0f172a";
              const stroke = isSimActive
                ? "#ffffff"
                : isSelected
                  ? "#6366f1"
                  : node.isAddon
                    ? "#a855f7"
                    : "#334155";

              return (
                <g
                  key={node.id}
                  data-testid={`canvas-node-${node.id}`}
                  data-req-active={isNodeDimmed ? "false" : "true"}
                  transform={`translate(${node.x}, ${node.y})`}
                  opacity={isNodeDimmed ? 0.22 : 1}
                  style={{ touchAction: "none" }}
                  className="cursor-pointer transition-opacity duration-200"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    try {
                      (e.currentTarget as Element).setPointerCapture?.(
                        e.pointerId,
                      );
                    } catch {}
                    setDraggingNodeId(node.id);
                  }}
                  onPointerUp={(e) => {
                    try {
                      (e.currentTarget as Element).releasePointerCapture?.(
                        e.pointerId,
                      );
                    } catch {}
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    state.selectNode(node.id);
                  }}
                >
                  <rect
                    x={-68}
                    y={-30}
                    width={136}
                    height={60}
                    rx={14}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected || isSimActive ? 3 : 2}
                    className={isSelected || isSimActive ? "sf-node-pulse" : ""}
                  />
                  <text
                    textAnchor="middle"
                    dy={-4}
                    fill="#f8fafc"
                    fontSize={11.5}
                    fontWeight={700}
                  >
                    {node.label}
                  </text>
                  <text
                    textAnchor="middle"
                    dy={13}
                    fill="#94a3b8"
                    fontSize={10}
                  >
                    {isMiningMode ? `Traffic: ${node.traffic}` : node.sub}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </main>
  );
}
