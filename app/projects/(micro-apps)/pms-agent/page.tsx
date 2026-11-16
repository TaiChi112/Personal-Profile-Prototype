"use client";

import {
  ArrowRight,
  CheckCircle2,
  FileCheck,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import React, { useTransition } from "react";
import { MicroAppShell } from "@/app/components/layout/MicroAppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  StatCard,
} from "@/app/components/primitives";
import { CalibrationBoard } from "./components/CalibrationBoard";
import { EmployeeSelector } from "./components/EmployeeSelector";
import { EvaluationStudio } from "./components/EvaluationStudio";
import { GoalCard } from "./components/GoalCard";
import { InCycleTracker } from "./components/InCycleTracker";
import { PublishStudio } from "./components/PublishStudio";
import { type FilterStatus, usePmsStore } from "./store/usePmsStore";

export default function PmsAgentPage() {
  const {
    selectedEmployeeId,
    goals,
    filterStatus,
    setFilterStatus,
    activeStage,
    setActiveStage,
    driftAlerts,
    evidences,
    evaluations,
    isGenerating,
    aiMode,
    aiSourceBadge,
    aiLastRedactionCount,
    setAiMode,
    generateDraftGoals,
    resetToDefaults,
  } = usePmsStore();

  const [isPending, startTransition] = useTransition();

  const handleGenerate = () => {
    startTransition(async () => {
      await generateDraftGoals(selectedEmployeeId);
    });
  };

  const filteredGoals = goals.filter((g) => {
    // Show goals matching selected employee
    if (g.employeeId !== selectedEmployeeId) return false;
    if (filterStatus === "ALL") return true;
    return g.status === filterStatus;
  });

  const endorsedCount = goals.filter(
    (g) => g.status === "ENDORSED_MANAGER",
  ).length;
  const confirmedCount = goals.filter(
    (g) => g.status === "CONFIRMED_EMPLOYEE",
  ).length;
  const avgSmartScore = Math.round(
    goals.reduce((acc, g) => acc + g.smartValidation.score, 0) /
      (goals.length || 1),
  );

  const aiStatusVariant =
    aiSourceBadge === "LIVE_GEMINI"
      ? "success"
      : aiSourceBadge === "LOCAL_FALLBACK"
        ? "warning"
        : "neutral";

  const driftAlertCount = driftAlerts.filter(
    (a) => a.severity !== "ON_TRACK",
  ).length;

  return (
    <MicroAppShell
      title="rsxyz PMS AI Agent Studio"
      subtitle="AI ร่าง คนตัดสิน: ระบบจัดทำเป้าหมายอัตโนมัติ ตรวจสอบเกณฑ์ SMART และผูกตัวชี้วัด (KPI) พร้อมค่า Baseline ตั้งแต่วันแรก"
      statusLabel={aiSourceBadge}
      statusVariant={aiStatusVariant}
      statusTestId="pms-ai-source-badge"
      backHref="/projects"
      backLabel="Back to Projects"
      contentClassName="w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-10"
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">EPIC-032</Badge>
          <Badge variant="success">
            <ShieldCheck className="w-3 h-3" />
            <span>
              PII Firewall: ON
              {aiLastRedactionCount > 0
                ? ` (${aiLastRedactionCount} masked)`
                : ""}
            </span>
          </Badge>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 gap-1">
            <Button
              size="xs"
              variant={aiMode === "AUTO" ? "primary" : "ghost"}
              onClick={() => setAiMode("AUTO")}
              className="font-mono"
            >
              AUTO (Gemini)
            </Button>
            <Button
              size="xs"
              variant={aiMode === "LOCAL_ONLY" ? "primary" : "ghost"}
              onClick={() => setAiMode("LOCAL_ONLY")}
              className="font-mono"
            >
              LOCAL_ONLY
            </Button>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={resetToDefaults}
            title="รีเซ็ตข้อมูล Mock ทั้งหมด"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset State</span>
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {/* PMS Swimlane Cycle Progress (Interactive Phase 1-5 Switcher) */}
        <Card tone="panel" className="p-3 sm:p-4 overflow-x-auto">
          <div className="flex items-center min-w-[660px] justify-between gap-2 text-xs">
            {(
              [
                {
                  stage: "PHASE_1_GOALS",
                  step: 1,
                  label: "Phase 1: Goal & KPI Binding",
                },
                {
                  stage: "PHASE_2_IN_CYCLE",
                  step: 2,
                  label: "Phase 2: ระหว่าง Cycle (ติดตามผล)",
                },
                {
                  stage: "PHASE_3_EVALUATION",
                  step: 3,
                  label: "Phase 3: Evaluation & Self-Review",
                },
                {
                  stage: "PHASE_4_CALIBRATION",
                  step: 4,
                  label: "Phase 4: Calibration",
                },
                {
                  stage: "PHASE_5_PUBLISH",
                  step: 5,
                  label: "Phase 5: Publish & IDP",
                },
              ] as const
            ).map((item, idx) => {
              const isActive = activeStage === item.stage;
              return (
                <React.Fragment key={item.stage}>
                  {idx > 0 && (
                    <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                  )}
                  <Button
                    size="sm"
                    variant={isActive ? "subtle" : "ghost"}
                    onClick={() => setActiveStage(item.stage)}
                    className={
                      isActive
                        ? "border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shadow-xs"
                        : ""
                    }
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isActive
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {item.step}
                    </span>
                    <span>{item.label}</span>
                  </Button>
                </React.Fragment>
              );
            })}
          </div>
        </Card>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard
            label="เป้าหมายทั้งหมดในรอบ"
            value={goals.length}
            icon={<Layers className="w-5 h-5 text-blue-500" />}
            valueClassName="font-mono"
          />
          <StatCard
            label="รับรองแล้ว (HITL)"
            value={endorsedCount}
            icon={<CheckCircle2 className="w-5 h-5 text-amber-500" />}
            valueClassName="font-mono text-amber-600 dark:text-amber-400"
          />
          <StatCard
            label="ยืนยันรอบ (Confirmed)"
            value={confirmedCount}
            icon={<FileCheck className="w-5 h-5 text-emerald-500" />}
            valueClassName="font-mono text-emerald-600 dark:text-emerald-400"
          />
          <StatCard
            label="SMART Avg Score"
            value={`${avgSmartScore}/100`}
            icon={<TrendingUp className="w-5 h-5 text-blue-500" />}
            valueClassName="font-mono text-blue-600 dark:text-blue-400"
          />
        </div>

        {/* Step 1: Employee Selector */}
        <EmployeeSelector />

        {activeStage === "PHASE_2_IN_CYCLE" ? (
          <InCycleTracker />
        ) : activeStage === "PHASE_3_EVALUATION" ? (
          <EvaluationStudio />
        ) : activeStage === "PHASE_4_CALIBRATION" ? (
          <CalibrationBoard />
        ) : activeStage === "PHASE_5_PUBLISH" ? (
          <PublishStudio />
        ) : (
          /* Step 2: Goal Studio Board */
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 font-semibold">
                  Step 2: AI Synthesis &amp; Human Endorsement
                </span>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  เป้าหมายที่ได้รับการร่างและผูกตัวชี้วัด
                </h2>
              </div>

              {/* Actions: Trigger AI Generation & Status Filter */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-slate-200/60 dark:bg-slate-800 p-1 text-xs gap-1">
                  {(
                    [
                      "ALL",
                      "DRAFT_AI",
                      "ENDORSED_MANAGER",
                      "CONFIRMED_EMPLOYEE",
                    ] as FilterStatus[]
                  ).map((st) => (
                    <Button
                      key={st}
                      size="xs"
                      variant={filterStatus === st ? "secondary" : "ghost"}
                      onClick={() => setFilterStatus(st)}
                    >
                      {st === "ALL" && "ทั้งหมด"}
                      {st === "DRAFT_AI" && "รอหัวหน้ารับรอง"}
                      {st === "ENDORSED_MANAGER" && "รับรองแล้ว"}
                      {st === "CONFIRMED_EMPLOYEE" && "ยืนยันแล้ว"}
                    </Button>
                  ))}
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleGenerate}
                  disabled={isGenerating || isPending}
                >
                  <Sparkles
                    className={`w-4 h-4 ${isGenerating || isPending ? "animate-spin" : ""}`}
                  />
                  <span>
                    {isGenerating || isPending
                      ? "กำลังสังเคราะห์..."
                      : "Generate AI Draft"}
                  </span>
                </Button>
              </div>
            </div>

            {/* Goal Cards Grid */}
            <div className="grid grid-cols-1 gap-5">
              {filteredGoals.length > 0 ? (
                filteredGoals.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} />
                ))
              ) : (
                <EmptyState
                  icon={<ShieldCheck className="w-8 h-8" />}
                  title="ไม่พบเป้าหมายในสถานะที่เลือก"
                  action={
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setFilterStatus("ALL")}
                    >
                      ดูเป้าหมายทั้งหมด
                    </Button>
                  }
                />
              )}
            </div>
          </section>
        )}

        {/* Footer Reference */}
        <footer className="border-t border-slate-200 dark:border-slate-800 pt-6 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span>อ้างอิงพิมพ์เขียวสถาปัตยกรรม: </span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              docs/architecture/pms-ai-agent-blueprint.md
            </span>
          </div>
          <div className="font-mono">
            EPIC-032 · Zero-DB Prototype (Phase 1-5 Complete · Evidences:{" "}
            {evidences.length} · Alerts: {driftAlertCount} · Evaluations:{" "}
            {evaluations.length})
          </div>
        </footer>
      </div>
    </MicroAppShell>
  );
}
