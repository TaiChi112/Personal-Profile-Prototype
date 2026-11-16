"use client";

import {
  Activity,
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  Database,
  MessageSquare,
  Send,
  ShieldCheck,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { Badge, Button, Card, Input } from "@/app/components/primitives";
import { type CheckInChannel, MOCK_EMPLOYEES } from "../store/mockData";
import { usePmsStore } from "../store/usePmsStore";

export function InCycleTracker() {
  const {
    selectedEmployeeId,
    goals,
    maskPii,
    currentCycleMonth,
    checkIns,
    evidences,
    driftAlerts,
    setCycleMonth,
    triggerBotCheckIn,
    submitEmployeeCheckIn,
    ingestSourceTelemetry,
    acknowledgeDriftAlert,
  } = usePmsStore();

  const employee =
    MOCK_EMPLOYEES.find((e) => e.id === selectedEmployeeId) ||
    MOCK_EMPLOYEES[0];
  const employeeGoals = goals.filter((g) => g.employeeId === employee.id);
  const primaryGoal = employeeGoals[0];

  const [selectedChannel, setSelectedChannel] =
    useState<CheckInChannel>("SLACK");
  const [replyDrafts, setReplyDrafts] = useState<
    Record<string, { text: string; value: string }>
  >({});
  const [telemetryValue, setTelemetryValue] = useState<string>("");
  const [telemetryNote, setTelemetryNote] = useState<string>("");

  const goalEvidences = evidences.filter((ev) => ev.employeeId === employee.id);
  const employeeCheckIns = checkIns.filter(
    (chk) => chk.employeeId === employee.id,
  );
  const employeeAlerts = driftAlerts.filter(
    (al) => al.employeeId === employee.id,
  );

  useEffect(() => {
    if (!primaryGoal) return;
    const latestEv = goalEvidences.find((e) => e.goalId === primaryGoal.id);
    setTelemetryValue(
      String(
        latestEv
          ? latestEv.metricSnapshot
          : primaryGoal.kpiBinding.baselineValue,
      ),
    );
  }, [selectedEmployeeId, primaryGoal?.id]);

  if (!primaryGoal) {
    return null;
  }

  const handleTriggerPing = () => {
    triggerBotCheckIn(primaryGoal.id, selectedChannel);
  };

  const handleSubmitCheckIn = (checkInId: string, fallbackVal: number) => {
    const draft = replyDrafts[checkInId];
    const parsedNum = Number(draft?.value);
    const valueToSubmit = Number.isFinite(parsedNum) ? parsedNum : fallbackVal;
    const replyText =
      draft?.text?.trim() ||
      `อัปเดตความคืบหน้าล่าสุดที่ ${valueToSubmit} ${primaryGoal.kpiBinding.unit}`;
    submitEmployeeCheckIn(checkInId, replyText, valueToSubmit);
  };

  const handleIngestTelemetry = () => {
    const parsed = Number(telemetryValue);
    if (!Number.isFinite(parsed)) return;
    ingestSourceTelemetry(primaryGoal.id, parsed, telemetryNote || undefined);
    setTelemetryNote("");
  };

  return (
    <section className="flex flex-col gap-6">
      {/* Top Bar: Cycle Month Controller & Privacy Indicator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>Phase 2: In-Cycle Tracking &amp; Multi-Channel Evidence</span>
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            ติดตามผลระหว่าง Cycle, Bot Check-in และสัญญาณเตือนเป้าหมายหลุด
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
            {[1, 2, 3, 4, 5, 6].map((month) => (
              <Button
                key={month}
                size="xs"
                variant={currentCycleMonth === month ? "primary" : "ghost"}
                onClick={() => setCycleMonth(month)}
                className="font-mono"
              >
                M{month}
              </Button>
            ))}
          </div>

          <Badge variant="success" className="px-3 py-1.5 rounded-xl text-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {maskPii
                ? `Bot Redacted ID: ${employee.anonymizedId}`
                : `Unmasked Identity: ${employee.name}`}
            </span>
          </Badge>
        </div>
      </div>

      {/* Drift Alert Cards (HITL Manager Governance) */}
      <div className="grid grid-cols-1 gap-4">
        {employeeAlerts.map((alert) => {
          const isCritical = alert.severity === "CRITICAL_DRIFT";
          const isRisk = alert.severity === "AT_RISK";
          const badgeVariant = isCritical
            ? "danger"
            : isRisk
              ? "warning"
              : "success";
          const barColor = isCritical
            ? "bg-rose-500"
            : isRisk
              ? "bg-amber-500"
              : "bg-emerald-500";

          return (
            <Card
              key={alert.id}
              tone="panel"
              className="p-5 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {isCritical || isRisk ? (
                    <AlertTriangle
                      className={`w-5 h-5 ${
                        isCritical ? "text-rose-500" : "text-amber-500"
                      }`}
                    />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {primaryGoal.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {primaryGoal.kpiBinding.metricName} (Baseline:{" "}
                      {primaryGoal.kpiBinding.baselineValue}{" "}
                      {primaryGoal.kpiBinding.unit} -&gt; Target:{" "}
                      {primaryGoal.kpiBinding.targetValue}{" "}
                      {primaryGoal.kpiBinding.unit})
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge
                    variant={badgeVariant}
                    className="rounded-full px-2.5 py-1 text-xs"
                  >
                    {alert.severity}
                  </Badge>
                  {(isCritical || isRisk) && !alert.acknowledged && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => acknowledgeDriftAlert(alert.id)}
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>Acknowledge Drift (HITL)</span>
                    </Button>
                  )}
                  {alert.acknowledged && (
                    <Badge
                      variant="success"
                      className="px-2.5 py-1 rounded-lg text-xs"
                    >
                      Manager Acknowledged
                    </Badge>
                  )}
                </div>
              </div>

              {/* Progress vs Expected Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-600 dark:text-slate-300">
                    Actual Progress: <strong>{alert.progressPct}%</strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Expected (Month {currentCycleMonth}/6):{" "}
                    <strong>{alert.expectedPct}%</strong>
                  </span>
                </div>
                <div className="relative h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${Math.min(100, alert.progressPct)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-900 dark:bg-white"
                    style={{ left: `${Math.min(100, alert.expectedPct)}%` }}
                    title={`Expected Milestone: ${alert.expectedPct}%`}
                  />
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                {alert.message}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Main 2-Column Interactive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Slack / LINE Bot Monthly Check-in Simulator */}
        <Card tone="panel" className="p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Monthly Bot Check-in Simulator
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              {(["SLACK", "LINE"] as CheckInChannel[]).map((ch) => (
                <Button
                  key={ch}
                  size="xs"
                  variant={selectedChannel === ch ? "primary" : "secondary"}
                  onClick={() => setSelectedChannel(ch)}
                  className="font-mono"
                >
                  {ch}
                </Button>
              ))}
              <Button size="sm" variant="primary" onClick={handleTriggerPing}>
                <Send className="w-3 h-3" />
                <span>Send Bot Ping</span>
              </Button>
            </div>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {employeeCheckIns.map((chk) => {
              const draft = replyDrafts[chk.id] || {
                text: chk.employeeReply || "",
                value: String(chk.reportedValue),
              };
              return (
                <Card
                  key={chk.id}
                  tone="subtle"
                  className="p-3.5 rounded-xl space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <Badge variant="accent">
                      {chk.channel} · {chk.monthLabel}
                    </Badge>
                    <span
                      className={`font-bold ${
                        chk.status === "SUBMITTED"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    {chk.botPrompt}
                  </p>

                  {chk.status === "PENDING" ? (
                    <div className="space-y-2">
                      <Input
                        type="text"
                        controlSize="sm"
                        value={draft.text}
                        onChange={(e) =>
                          setReplyDrafts({
                            ...replyDrafts,
                            [chk.id]: { ...draft, text: e.target.value },
                          })
                        }
                        placeholder="พิมพ์คำตอบสั้นๆ ของพนักงาน..."
                      />
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          step="0.5"
                          controlSize="sm"
                          wrapperClassName="w-28"
                          value={draft.value}
                          onChange={(e) =>
                            setReplyDrafts({
                              ...replyDrafts,
                              [chk.id]: { ...draft, value: e.target.value },
                            })
                          }
                          aria-label="Reported metric value"
                          className="font-mono"
                        />
                        <span className="text-xs text-slate-500">
                          {primaryGoal.kpiBinding.unit}
                        </span>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            handleSubmitCheckIn(chk.id, chk.reportedValue)
                          }
                          className="ml-auto bg-emerald-600 hover:bg-emerald-700 border-emerald-500/40"
                        >
                          Submit Bot Reply
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900">
                      <strong>Employee Reply:</strong> {chk.employeeReply} (
                      <span className="font-mono">
                        {chk.reportedValue} {primaryGoal.kpiBinding.unit}
                      </span>
                      )
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </Card>

        {/* Right: Automated Source Telemetry Sync & Evidence Ledger */}
        <Card tone="panel" className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Telemetry Collector &amp; Evidence Ledger
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {primaryGoal.kpiBinding.dataSourceType}
            </span>
          </div>

          <Card tone="subtle" className="p-3.5 rounded-xl space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-blue-500" />
              <span>
                Ingest Metric From {primaryGoal.kpiBinding.dataSourceUri}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                step="0.5"
                controlSize="sm"
                wrapperClassName="w-28"
                value={telemetryValue}
                onChange={(e) => setTelemetryValue(e.target.value)}
                aria-label="Telemetry value"
                className="font-mono"
              />
              <Input
                type="text"
                controlSize="sm"
                wrapperClassName="flex-1 min-w-[160px]"
                value={telemetryNote}
                onChange={(e) => setTelemetryNote(e.target.value)}
                placeholder="หมายเหตุหลักฐานเพิ่มเติม (ไม่บังคับ)..."
              />
              <Button
                size="sm"
                variant="primary"
                onClick={handleIngestTelemetry}
              >
                Sync Telemetry
              </Button>
            </div>
          </Card>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {goalEvidences.map((ev) => (
              <Card
                key={ev.id}
                tone="subtle"
                className="p-3 rounded-xl text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <Badge variant="neutral">{ev.sourceType}</Badge>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {ev.metricSnapshot} {primaryGoal.kpiBinding.unit}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-200">
                  {ev.summary}
                </p>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {ev.verifiedUri}
                </div>
              </Card>
            ))}
          </div>
        </Card>
      </div>
    </section>
  );
}
