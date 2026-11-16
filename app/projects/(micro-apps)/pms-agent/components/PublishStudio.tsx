"use client";

import {
  ArrowUpRight,
  CheckCircle2,
  Compass,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { Badge, Button, Card, Textarea } from "@/app/components/primitives";
import { TONE_PROFILES } from "../engine/publishEngine";
import { type CorporateTone, MOCK_EMPLOYEES } from "../store/mockData";
import { usePmsStore } from "../store/usePmsStore";

const TONE_KEYS: CorporateTone[] = [
  "COACHING_GROWTH",
  "EXECUTIVE_DIRECT",
  "EMPATHETIC_SUPPORT",
];

export function PublishStudio() {
  const {
    selectedEmployeeId,
    publishPackages,
    maskPii,
    setActiveStage,
    generatePublishPackageWithBridge,
    updatePublishPackage,
    publishFeedbackPackage,
    feedIdpToNextCycleGoal,
  } = usePmsStore();

  const employee =
    MOCK_EMPLOYEES.find((e) => e.id === selectedEmployeeId) ||
    MOCK_EMPLOYEES[0];

  const employeePackages = publishPackages.filter(
    (pkg) => pkg.employeeId === employee.id,
  );

  const [selectedTone, setSelectedTone] = useState<CorporateTone>(
    employeePackages[0]?.tone ?? "COACHING_GROWTH",
  );
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>(
    {},
  );
  const [idpDrafts, setIdpDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const nextFeedback: Record<string, string> = {};
    const nextIdp: Record<string, string> = {};
    for (const pkg of employeePackages) {
      nextFeedback[pkg.id] = pkg.hrEditedFeedback;
      nextIdp[pkg.id] = pkg.idpActionPlan;
    }
    setFeedbackDrafts(nextFeedback);
    setIdpDrafts(nextIdp);
    if (employeePackages[0]) {
      setSelectedTone(employeePackages[0].tone);
    }
  }, [selectedEmployeeId, publishPackages]);

  const handleRegenerateTone = (tone: CorporateTone) => {
    setSelectedTone(tone);
    void generatePublishPackageWithBridge(employee.id, tone);
  };

  return (
    <section className="flex flex-col gap-6">
      {/* Header Bar */}
      <Card
        tone="panel"
        className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5" />
            <span>
              Phase 5: Publishing, Tone-of-Voice &amp; Continuous IDP Loop
            </span>
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            ส่งมอบ Feedback ตาม Tone องค์กร และต่อยอด IDP สู่เป้าหมายรอบถัดไป
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Effort Shift: ลดเวลา HR เกลาคำ Feedback (28%) เหลือเพียงตรวจสอบก่อนส่ง
            (7%)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="success" className="px-3 py-1.5 rounded-xl text-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {maskPii
                ? `Letter Recipient: ${employee.anonymizedId}`
                : `Letter Recipient: ${employee.name}`}
            </span>
          </Badge>

          <Button
            size="sm"
            variant="primary"
            onClick={() => handleRegenerateTone(selectedTone)}
            className="bg-teal-600 hover:bg-teal-700 border-teal-500/40"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Tone &amp; Calibrated Score</span>
          </Button>
        </div>
      </Card>

      {/* Tone-of-Voice Selector */}
      <Card
        tone="panel"
        className="p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-teal-500" />
          <span>Corporate Tone of Voice Profile:</span>
        </span>
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Corporate Tone of Voice"
        >
          {TONE_KEYS.map((toneKey) => (
            <Button
              key={toneKey}
              size="sm"
              variant={selectedTone === toneKey ? "primary" : "subtle"}
              onClick={() => handleRegenerateTone(toneKey)}
              className={
                selectedTone === toneKey
                  ? "bg-teal-600 hover:bg-teal-700 border-teal-600"
                  : ""
              }
            >
              {TONE_PROFILES[toneKey].label}
            </Button>
          ))}
        </div>
      </Card>

      {/* Publish & IDP Packages */}
      <div className="grid grid-cols-1 gap-6">
        {employeePackages.map((pkg) => {
          const isPublished = pkg.status === "PUBLISHED";

          return (
            <Card
              key={pkg.id}
              tone="panel"
              className="p-5 sm:p-6 flex flex-col gap-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={isPublished ? "success" : "info"}
                    className="rounded-full px-2.5 py-0.5 text-[11px]"
                  >
                    {pkg.status}
                  </Badge>
                  <Badge
                    variant="neutral"
                    className="rounded-full px-2.5 py-0.5 text-[11px]"
                  >
                    Calibrated Score: {pkg.calibratedScore.toFixed(1)}/5.0
                  </Badge>
                  <Badge
                    variant="neutral"
                    className="rounded-full px-2.5 py-0.5 text-[11px]"
                  >
                    Tone: {pkg.tone}
                  </Badge>
                </div>

                {pkg.fedToNextCycle && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setActiveStage("PHASE_1_GOALS")}
                    className="text-blue-600 dark:text-blue-400"
                  >
                    <span>View Next-Cycle Goal in Phase 1</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left 7 cols: HR Feedback Letter Editor */}
                <div className="lg:col-span-7 flex flex-col gap-2.5">
                  <Textarea
                    id={`feedback-${pkg.id}`}
                    label="AI Feedback Draft (HR Review & Approve Before Delivery)"
                    aria-label={`Feedback draft for ${pkg.goalId}`}
                    rows={8}
                    controlSize="sm"
                    value={feedbackDrafts[pkg.id] ?? pkg.hrEditedFeedback}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFeedbackDrafts((prev) => ({ ...prev, [pkg.id]: val }));
                      updatePublishPackage(
                        pkg.id,
                        val,
                        idpDrafts[pkg.id] ?? pkg.idpActionPlan,
                      );
                    }}
                    className="text-xs leading-relaxed"
                  />
                </div>

                {/* Right 5 cols: IDP & Continuous Loop Seed */}
                <Card
                  tone="subtle"
                  className="lg:col-span-5 flex flex-col gap-3 border-teal-200 dark:border-teal-900/50 rounded-xl p-4 bg-teal-50/40 dark:bg-teal-950/20"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800 dark:text-teal-300">
                    <Compass className="w-4 h-4" />
                    <span>Next-Cycle IDP Builder</span>
                  </div>

                  <div>
                    <span className="text-[11px] font-mono text-slate-500 block">
                      Focus Competency
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {pkg.idpFocusSkill}
                    </span>
                  </div>

                  <Textarea
                    id={`idp-${pkg.id}`}
                    label="Actionable IDP Plan"
                    aria-label={`IDP action plan for ${pkg.goalId}`}
                    rows={3}
                    controlSize="sm"
                    value={idpDrafts[pkg.id] ?? pkg.idpActionPlan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIdpDrafts((prev) => ({ ...prev, [pkg.id]: val }));
                      updatePublishPackage(
                        pkg.id,
                        feedbackDrafts[pkg.id] ?? pkg.hrEditedFeedback,
                        val,
                      );
                    }}
                    className="text-xs"
                  />

                  <div className="border-t border-teal-200/70 dark:border-teal-800/70 pt-2.5 text-xs">
                    <span className="text-[10px] font-mono uppercase text-teal-700 dark:text-teal-400 block">
                      Continuous Feedback Loop Preview
                    </span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                      {pkg.nextCycleGoalTitle}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Suggested Target: {pkg.nextCycleTargetValue}
                    </p>
                  </div>
                </Card>
              </div>

              {/* Action Bar: HR Publish HITL + Feed IDP Loop */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {pkg.publishedBy
                    ? `Published by ${pkg.publishedBy}`
                    : "Pending HR People Partner inspection prior to employee delivery"}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => publishFeedbackPackage(pkg.id)}
                    className="bg-emerald-600 hover:bg-emerald-700 border-emerald-500/40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {isPublished
                        ? "Published (HR Verified)"
                        : "Approve & Publish Feedback (HR HITL)"}
                    </span>
                  </Button>

                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => feedIdpToNextCycleGoal(pkg.id)}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>
                      {pkg.fedToNextCycle
                        ? "IDP Seeded in Next Cycle"
                        : "Feed IDP into Next Cycle Goals"}
                    </span>
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
