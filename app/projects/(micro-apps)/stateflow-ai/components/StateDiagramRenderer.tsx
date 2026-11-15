"use client";

import React, { useMemo } from "react";
import type { SowGraphDiffResult } from "../engine/sowDiffEngine";
import type { EdgeType, StateEdge, StateNode } from "../engine/types";

const EDGE_COLORS: Record<EdgeType, { stroke: string; marker: string }> = {
  forward: { stroke: "#34d399", marker: "url(#arrow-forward)" },
  loop: { stroke: "#fbbf24", marker: "url(#arrow-loop)" },
  fallback: { stroke: "#f43f5e", marker: "url(#arrow-fallback)" },
  leapfrog: { stroke: "#c084fc", marker: "url(#arrow-leapfrog)" },
};

export interface StateDiagramRendererProps {
  nodes: StateNode[];
  edges: StateEdge[];
  sowDiff?: SowGraphDiffResult | null;
  baselineNodes?: StateNode[];
  showDiffOverlay?: boolean;
  selectedNodeId?: string | null;
  selectedEdgeId?: string | null;
  highlightedNodeId?: string | null;
  highlightedEdgeIds?: string[];
  isMiningMode?: boolean;
  isFiltered?: boolean;
  activeNodeIdSet?: Set<string>;
  activeEdgeIdSet?: Set<string>;
  readOnly?: boolean;
  viewBox?: string;
  zoomScale?: number;
  svgRef?: React.Ref<SVGSVGElement>;
  className?: string;
  style?: React.CSSProperties;
  testIdPrefix?: string;
  commentTargetId?: string | null;
  commentCounts?: Record<string, number>;
  onNodeClick?: (node: StateNode, event: React.MouseEvent) => void;
  onEdgeClick?: (edge: StateEdge, event: React.MouseEvent) => void;
  onNodePointerDown?: (node: StateNode, event: React.PointerEvent) => void;
  onNodePointerUp?: (node: StateNode, event: React.PointerEvent) => void;
}

export function StateDiagramRenderer({
  nodes,
  edges,
  sowDiff,
  baselineNodes,
  showDiffOverlay = false,
  selectedNodeId = null,
  selectedEdgeId = null,
  highlightedNodeId = null,
  highlightedEdgeIds = [],
  isMiningMode = false,
  isFiltered = false,
  activeNodeIdSet,
  activeEdgeIdSet,
  readOnly = false,
  viewBox,
  zoomScale = 1,
  svgRef,
  className = "w-full h-full select-none touch-pan-y",
  style,
  testIdPrefix = "",
  commentTargetId = null,
  commentCounts = {},
  onNodeClick,
  onEdgeClick,
  onNodePointerDown,
  onNodePointerUp,
}: StateDiagramRendererProps) {
  const nodeMap = useMemo(() => {
    const map: Record<string, StateNode> = {};
    for (const n of nodes) {
      map[n.id] = n;
    }
    return map;
  }, [nodes]);

  const baseNodeMap = useMemo(() => {
    const list = baselineNodes ?? sowDiff?.removedNodes ?? [];
    const map = new Map<string, StateNode>();
    for (const n of list) {
      map.set(n.id, n);
    }
    return map;
  }, [baselineNodes, sowDiff?.removedNodes]);

  const highlightedSet = useMemo(
    () => new Set(highlightedEdgeIds),
    [highlightedEdgeIds],
  );

  const viewWidth = Math.round(1000 / zoomScale);
  const viewHeight = Math.round(620 / zoomScale);
  const viewX = Math.round((1000 - viewWidth) / 2);
  const viewY = Math.round((620 - viewHeight) / 2);
  const computedViewBox =
    viewBox ?? `${viewX} ${viewY} ${viewWidth} ${viewHeight}`;

  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox={computedViewBox}
      preserveAspectRatio="xMidYMid meet"
      style={style}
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
        <marker
          id="arrow-emerald"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
        </marker>
        <marker
          id="arrow-amber"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
        </marker>
        <marker
          id="arrow-ghost"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#f43f5e" />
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
        {edges.map((edge) => {
          const s = nodeMap[edge.from];
          const t = nodeMap[edge.to];
          if (!s || !t) return null;

          const isAddedEdge =
            showDiffOverlay && sowDiff?.addedEdgeIds.includes(edge.id);
          const isModifiedEdge =
            showDiffOverlay && sowDiff?.modifiedEdgeIds.includes(edge.id);
          const diffStatus = isAddedEdge
            ? "added"
            : isModifiedEdge
              ? "modified"
              : undefined;

          const isHighlighted =
            highlightedSet.has(edge.id) ||
            edge.id === selectedEdgeId ||
            edge.id === commentTargetId;
          const isEdgeDimmed =
            isFiltered && activeEdgeIdSet && !activeEdgeIdSet.has(edge.id);
          const palette = EDGE_COLORS[edge.type] || EDGE_COLORS.forward;
          const strokeColor = isHighlighted
            ? "#ffffff"
            : isAddedEdge
              ? "#10b981"
              : isModifiedEdge
                ? "#f59e0b"
                : palette.stroke;
          const marker = isHighlighted
            ? "url(#arrow-active)"
            : isAddedEdge
              ? "url(#arrow-emerald)"
              : isModifiedEdge
                ? "url(#arrow-amber)"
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
            <g
              key={edge.id}
              className={onEdgeClick ? "cursor-pointer" : undefined}
              onClick={(e) => onEdgeClick?.(edge, e)}
            >
              {/* Invisible thicker hit-box path for easier clicking */}
              {onEdgeClick && (
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                />
              )}
              <path
                data-testid={`${testIdPrefix}canvas-edge-${edge.id}`}
                data-diff-status={diffStatus}
                d={pathD}
                fill="none"
                stroke={strokeColor}
                strokeWidth={
                  isHighlighted
                    ? 3.5
                    : isAddedEdge || isModifiedEdge
                      ? 2.5
                      : isMiningMode
                        ? 2.5
                        : 1.8
                }
                strokeDasharray={isAddedEdge ? "4,3" : undefined}
                markerEnd={marker}
                opacity={isEdgeDimmed ? 0.18 : isHighlighted ? 1 : 0.78}
                className={
                  isHighlighted || isMiningMode ? "sf-edge-animated" : ""
                }
              />
            </g>
          );
        })}

        {/* Ghost Removed Edges */}
        {showDiffOverlay &&
          sowDiff &&
          sowDiff.removedEdges.map((edge) => {
            const s = nodeMap[edge.from] || baseNodeMap.get(edge.from);
            const t = nodeMap[edge.to] || baseNodeMap.get(edge.to);
            if (!s || !t) return null;
            const dy = t.y - s.y;
            const mx = (s.x + t.x) / 2;
            const my = (s.y + t.y) / 2;
            const curveOffset =
              edge.type === "fallback"
                ? 55
                : edge.type === "leapfrog"
                  ? -110
                  : 0;
            const cx = mx - dy * 0.18 + curveOffset * 0.2;
            const cy = my + curveOffset;
            const pathD = `M ${s.x} ${s.y} Q ${cx} ${cy} ${t.x} ${t.y}`;
            return (
              <path
                key={`ghost-edge-${edge.id}`}
                data-testid={`${testIdPrefix}canvas-ghost-edge-${edge.id}`}
                data-diff-status="removed"
                d={pathD}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={1.8}
                strokeDasharray="4,4"
                opacity={0.35}
                markerEnd="url(#arrow-ghost)"
              />
            );
          })}
      </g>

      {/* Layer 2: Edge Labels */}
      <g>
        {edges.map((edge) => {
          const s = nodeMap[edge.from];
          const t = nodeMap[edge.to];
          if (!s || !t) return null;

          const isHighlighted =
            highlightedSet.has(edge.id) ||
            edge.id === selectedEdgeId ||
            edge.id === commentTargetId;
          const isEdgeDimmed =
            isFiltered && activeEdgeIdSet && !activeEdgeIdSet.has(edge.id);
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
          const commentCount = commentCounts[edge.id] ?? 0;

          return (
            <g
              key={`lbl-${edge.id}`}
              transform={`translate(${labelX}, ${labelY})`}
              opacity={isEdgeDimmed ? 0.18 : 1}
              className={onEdgeClick ? "cursor-pointer" : undefined}
              onClick={(e) => onEdgeClick?.(edge, e)}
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
              {commentCount > 0 && (
                <g transform={`translate(${rectWidth / 2 - 4}, -12)`}>
                  <circle
                    cx={7}
                    cy={7}
                    r={7}
                    fill="#7c3aed"
                    stroke="#c4b5fd"
                    strokeWidth={1}
                  />
                  <text
                    x={7}
                    y={10}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={8.5}
                    fontWeight={700}
                  >
                    {commentCount}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* Layer 3: State Nodes */}
      <g>
        {nodes.map((node) => {
          const isSelected = node.id === selectedNodeId;
          const isSimActive = node.id === highlightedNodeId;
          const isCommentTarget = node.id === commentTargetId;
          const isNodeDimmed =
            isFiltered && activeNodeIdSet && !activeNodeIdSet.has(node.id);

          const isAddedNode =
            showDiffOverlay && sowDiff?.addedNodeIds.includes(node.id);
          const isModifiedNode =
            showDiffOverlay && sowDiff?.modifiedNodeIds.includes(node.id);
          const diffStatus = isAddedNode
            ? "added"
            : isModifiedNode
              ? "modified"
              : undefined;

          const fill = isSimActive
            ? "#312e81"
            : node.isAddon
              ? "#1e1b4b"
              : "#0f172a";
          const stroke = isSimActive
            ? "#ffffff"
            : isAddedNode
              ? "#10b981"
              : isModifiedNode
                ? "#f59e0b"
                : isSelected
                  ? "#6366f1"
                  : node.isAddon
                    ? "#a855f7"
                    : "#334155";

          const commentCount = commentCounts[node.id] ?? 0;

          return (
            <g
              key={node.id}
              data-testid={`${testIdPrefix}canvas-node-${node.id}`}
              data-diff-status={diffStatus}
              data-req-active={isNodeDimmed ? "false" : "true"}
              transform={`translate(${node.x}, ${node.y})`}
              opacity={isNodeDimmed ? 0.22 : 1}
              style={{ touchAction: readOnly ? "auto" : "none" }}
              className="cursor-pointer transition-opacity duration-200"
              onPointerDown={(e) => {
                if (readOnly) return;
                onNodePointerDown?.(node, e);
              }}
              onPointerUp={(e) => {
                if (readOnly) return;
                onNodePointerUp?.(node, e);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onNodeClick?.(node, e);
              }}
            >
              {/* Comment target focus glow ring */}
              {isCommentTarget && (
                <rect
                  x={-74}
                  y={-36}
                  width={148}
                  height={72}
                  rx={18}
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth={2.5}
                  strokeDasharray="4,3"
                  className="sf-node-pulse"
                />
              )}

              <rect
                x={-68}
                y={-30}
                width={136}
                height={60}
                rx={14}
                fill={fill}
                stroke={stroke}
                strokeWidth={
                  isSelected || isSimActive || isAddedNode || isModifiedNode
                    ? 3
                    : 2
                }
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
              <text textAnchor="middle" dy={13} fill="#94a3b8" fontSize={10}>
                {isMiningMode ? `Traffic: ${node.traffic}` : node.sub}
              </text>

              {/* Inline comment count badge */}
              {commentCount > 0 && (
                <g transform="translate(-62, -38)">
                  <rect
                    width={26}
                    height={16}
                    rx={5}
                    fill="#581c87"
                    stroke="#a855f7"
                    strokeWidth={1}
                  />
                  <text
                    x={13}
                    y={11}
                    textAnchor="middle"
                    fill="#f3e8ff"
                    fontSize={9.5}
                    fontWeight={700}
                  >
                    {commentCount}
                  </text>
                </g>
              )}

              {/* Diff Badges */}
              {isAddedNode && (
                <g transform="translate(26, -38)">
                  <rect
                    width={40}
                    height={16}
                    rx={4}
                    fill="#064e3b"
                    stroke="#10b981"
                    strokeWidth={1}
                  />
                  <text
                    x={20}
                    y={11}
                    textAnchor="middle"
                    fill="#34d399"
                    fontSize={9.5}
                    fontWeight={800}
                  >
                    +NEW
                  </text>
                </g>
              )}
              {isModifiedNode && (
                <g transform="translate(28, -38)">
                  <rect
                    width={36}
                    height={16}
                    rx={4}
                    fill="#78350f"
                    stroke="#f59e0b"
                    strokeWidth={1}
                  />
                  <text
                    x={18}
                    y={11}
                    textAnchor="middle"
                    fill="#fbbf24"
                    fontSize={9.5}
                    fontWeight={800}
                  >
                    MOD
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Ghost Removed Nodes */}
        {showDiffOverlay &&
          sowDiff &&
          sowDiff.removedNodes.map((node) => (
            <g
              key={`ghost-node-${node.id}`}
              data-testid={`${testIdPrefix}canvas-ghost-node-${node.id}`}
              data-diff-status="removed"
              transform={`translate(${node.x}, ${node.y})`}
              opacity={0.35}
              className="pointer-events-none select-none"
            >
              <rect
                x={-68}
                y={-30}
                width={136}
                height={60}
                rx={14}
                fill="#1e1014"
                stroke="#f43f5e"
                strokeWidth={1.8}
                strokeDasharray="5,4"
              />
              <text
                textAnchor="middle"
                dy={-4}
                fill="#fda4af"
                fontSize={11.5}
                fontWeight={700}
              >
                {node.label}
              </text>
              <text textAnchor="middle" dy={13} fill="#fda4af" fontSize={10}>
                {node.sub}
              </text>
              <g transform="translate(18, -38)">
                <rect
                  width={50}
                  height={16}
                  rx={4}
                  fill="#881337"
                  stroke="#f43f5e"
                  strokeWidth={1}
                />
                <text
                  x={25}
                  y={11}
                  textAnchor="middle"
                  fill="#fecdd3"
                  fontSize={9}
                  fontWeight={800}
                >
                  REMOVED
                </text>
              </g>
            </g>
          ))}
      </g>
    </svg>
  );
}
