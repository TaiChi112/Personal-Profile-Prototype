# EPIC-039: StateFlow AI Progressive 2-Step UX, Floating Drawers & Resilient Repository

**Status:** DONE  
**Date:** 2026-11-14  

## Objectives
1. Separate **Project Directory Hub** (`/projects/stateflow-ai`) from **Clean Studio Workspace** (`/projects/stateflow-ai/[presetId]`) while preserving `?preset=...` share links.
2. Convert desktop sidebars (`LeftOrchestratorSidebar`, `RightInspectorSidebar`) into floating slide-over drawers so the SVG canvas maintains `>= 70%` viewport height/width without layout shift.
3. Align copywriting to reflect **Engineer-Orchestrated State Architecture & Controlled AI Agent Specs**, rename `pms` preset inside `stateflow-ai/store/presets.ts` to `HR Goal & Calibration Workflow`, and resolve `MissingSecret` on `/api/auth/session` in local dev.
4. Complete `PrismaStateFlowWorkflowRepository` + `ResilientStateFlowWorkflowRepository` (`2500ms` timeout guard -> `MemoryStateFlowWorkflowRepository` failover) and round-trip `businessRequirements` through `/api/stateflow/workflows`.
