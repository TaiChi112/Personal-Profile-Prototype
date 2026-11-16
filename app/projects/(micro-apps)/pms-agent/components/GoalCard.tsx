"use client";

import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  Save,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import React, { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Input,
  Textarea,
} from "@/app/components/primitives";
import { type GoalDraft } from "../store/mockData";
import { usePmsStore } from "../store/usePmsStore";

interface GoalCardProps {
  goal: GoalDraft;
}

export function GoalCard({ goal }: GoalCardProps) {
  const { endorseGoal, confirmGoal, updateGoalText } = usePmsStore();
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(goal.title);
  const [editDescription, setEditDescription] = useState(goal.description);

  const handleSave = () => {
    updateGoalText(goal.id, editTitle, editDescription);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditTitle(goal.title);
    setEditDescription(goal.description);
    setIsEditing(false);
  };

  const getStatusBadge = () => {
    switch (goal.status) {
      case "DRAFT_AI":
        return (
          <Badge variant="info" className="rounded-full px-2.5 py-1 text-xs">
            <Sparkles className="w-3.5 h-3.5" />
            AI ร่าง (Awaiting Endorsement)
          </Badge>
        );
      case "ENDORSED_MANAGER":
        return (
          <Badge variant="warning" className="rounded-full px-2.5 py-1 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            หัวหน้ารับรองแล้ว (Manager Endorsed)
          </Badge>
        );
      case "CONFIRMED_EMPLOYEE":
        return (
          <Badge variant="success" className="rounded-full px-2.5 py-1 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            พนักงานยืนยันแล้ว (Cycle Confirmed)
          </Badge>
        );
      default:
        return null;
    }
  };

  const confidencePercent = Math.round(goal.confidenceScore * 100);

  return (
    <Card
      tone="panel"
      className="p-6 flex flex-col gap-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
    >
      {/* Header: Status & Confidence */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
        <div className="flex items-center gap-2">
          {getStatusBadge()}
          <Badge variant="neutral">ID: {goal.id}</Badge>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>AI Confidence:</span>
          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
            {confidencePercent}%
          </span>
        </div>
      </div>

      {/* Goal Title & Description */}
      <div>
        {isEditing ? (
          <div className="flex flex-col gap-3">
            <Input
              type="text"
              controlSize="sm"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="text-sm font-semibold"
            />
            <Textarea
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              rows={3}
              controlSize="sm"
              className="text-sm"
            />
            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" onClick={handleSave}>
                <Save className="w-3.5 h-3.5" />
                บันทึกการแก้ไข
              </Button>
              <Button size="sm" variant="secondary" onClick={handleCancel}>
                <X className="w-3.5 h-3.5" />
                ยกเลิก
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {goal.title}
              </h3>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setIsEditing(true)}
                title="แก้ไขเป้าหมาย"
                aria-label="แก้ไขเป้าหมาย"
                className="p-1 shrink-0"
              >
                <Edit3 className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              {goal.description}
            </p>
          </div>
        )}
      </div>

      {/* KPI & Baseline Binding Box (Core Feature P1) */}
      <Card tone="subtle" className="rounded-xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wide">
              KPI & Baseline Binding (หลักฐานรอบประเมิน)
            </span>
          </div>
          <Badge variant="success">P1 Mandatory</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
              ตัวชี้วัด (Metric Name):
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
              {goal.kpiBinding.metricName}
            </span>
          </div>

          <div>
            <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
              เปรียบเทียบค่าตั้งต้น กับ เป้าหมาย:
            </span>
            <div className="flex items-center gap-2 mt-0.5 font-mono font-bold">
              <span className="text-slate-600 dark:text-slate-400">
                Baseline: {goal.kpiBinding.baselineValue} {goal.kpiBinding.unit}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 dark:text-blue-400">
                Target: {goal.kpiBinding.targetValue} {goal.kpiBinding.unit}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/60 dark:border-slate-700/60 pt-2 font-mono">
          <Database className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          <span className="truncate">
            Data Source: {goal.kpiBinding.dataSourceUri}
          </span>
        </div>
      </Card>

      {/* SMART Validation Score Box */}
      <Card tone="panel" className="rounded-xl p-3.5 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            SMART Criteria Validation
          </span>
          <Badge variant="accent">
            Score: {goal.smartValidation.score}/100
          </Badge>
        </div>

        {/* 5 SMART Check Pills */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["[S] Specific", goal.smartValidation.specific],
              ["[M] Measurable", goal.smartValidation.measurable],
              ["[A] Achievable", goal.smartValidation.achievable],
              ["[R] Relevant", goal.smartValidation.relevant],
              ["[T] Time-bound", goal.smartValidation.timeBound],
            ] as const
          ).map(([label, pass]) => (
            <Badge key={label} variant={pass ? "success" : "neutral"}>
              {label}
            </Badge>
          ))}
        </div>

        {/* Critiques */}
        <ul className="text-[11px] text-slate-500 dark:text-slate-400 list-disc list-inside space-y-0.5 pt-1">
          {goal.smartValidation.critique.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      </Card>

      {/* HITL Action Controls (Bottom Footer) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
          <Clock className="w-3 h-3" />
          <span>
            Updated:{" "}
            {new Date(goal.updatedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {goal.status === "DRAFT_AI" && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => endorseGoal(goal.id)}
              className="bg-amber-600 hover:bg-amber-700 border-amber-500/40"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              หัวหน้ารับรองร่าง (Manager Endorse)
            </Button>
          )}

          {goal.status === "ENDORSED_MANAGER" && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => confirmGoal(goal.id)}
              className="bg-emerald-600 hover:bg-emerald-700 border-emerald-500/40"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              พนักงานยืนยันเป้าหมาย (Employee Confirm)
            </Button>
          )}

          {goal.status === "CONFIRMED_EMPLOYEE" && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              พร้อมสำหรับการติดตามผลในรอบ (Phase 2)
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
