"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  KeyRound,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type React from "react";
import { useState } from "react";
import type {
  ApprovalAuditEvent,
  ClientDecisionType,
  ClientReviewPackage,
  ClientReviewPackageStatus,
  ReviewComment,
  ReviewCommentTargetType,
} from "../engine/sowDiffEngine";

export interface CommentTargetSelection {
  targetType: ReviewCommentTargetType;
  targetId?: string;
  targetLabel?: string;
}

export function getStatusBadgeStyle(status: ClientReviewPackageStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "APPROVED":
      return {
        label: "APPROVED",
        className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
      };
    case "REJECTED":
      return {
        label: "REJECTED",
        className: "bg-rose-500/15 text-rose-300 border-rose-500/40",
      };
    case "PENDING_CLIENT_APPROVAL":
    case "PENDING_REVIEW":
      return {
        label: "PENDING CLIENT APPROVAL",
        className: "bg-amber-500/15 text-amber-300 border-amber-500/40",
      };
    default:
      return {
        label: "DRAFT",
        className: "bg-slate-700/60 text-slate-300 border-slate-600",
      };
  }
}

export function formatSignedThb(delta: number): string {
  if (delta === 0) return "0 THB";
  return `${delta > 0 ? "+" : ""}${delta.toLocaleString()} THB`;
}

export function formatSignedInt(delta: number): string {
  return `${delta >= 0 ? "+" : ""}${delta}`;
}

export interface PortalPinGateProps {
  reviewToken: string;
  isSubmitting: boolean;
  errorMessage: string | null;
  onUnlock: (pin: string) => Promise<void>;
}

export function PortalPinGate({
  reviewToken,
  isSubmitting,
  errorMessage,
  onUnlock,
}: PortalPinGateProps) {
  const [pinInput, setPinInput] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) return;
    await onUnlock(trimmed);
  };

  return (
    <div
      data-testid="portal-pin-gate"
      className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
              StateFlow AI Client Portal
            </p>
            <h1 className="text-lg font-bold text-white">
              Protected Change-Order Package
            </h1>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Enter the 4-to-8 character client PIN passcode to inspect Baseline vs.
          Proposed scope diffs and sign off on review{" "}
          <span className="font-mono text-indigo-300">
            {reviewToken.slice(0, 10)}...
          </span>
          .
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Client Passcode (PIN)
            </span>
            <input
              type="password"
              inputMode="text"
              autoComplete="one-time-code"
              data-testid="portal-pin-input"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter 4-8 character PIN"
              minLength={4}
              maxLength={8}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </label>

          {errorMessage && (
            <div
              data-testid="portal-pin-error"
              className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || pinInput.trim().length < 4}
            data-testid="portal-unlock-pin-btn"
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Lock className="w-4 h-4" />
            <span>{isSubmitting ? "Verifying..." : "Unlock Change Order"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export interface PortalCommentThreadProps {
  comments: ReviewComment[];
  selectedTarget: CommentTargetSelection;
  isSubmitting: boolean;
  onClearTarget: () => void;
  onSubmitComment: (input: {
    authorName: string;
    message: string;
  }) => Promise<boolean>;
}

export function PortalCommentThread({
  comments,
  selectedTarget,
  isSubmitting,
  onClearTarget,
  onSubmitComment,
}: PortalCommentThreadProps) {
  const [authorName, setAuthorName] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authorName.trim().length < 2 || message.trim().length < 2) return;
    const ok = await onSubmitComment({
      authorName: authorName.trim(),
      message: message.trim(),
    });
    if (ok) {
      setMessage("");
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-white">
            Inline Stakeholder Comments ({comments.length})
          </h2>
        </div>
        <span className="text-[11px] text-slate-400">
          Click any state or edge on the Proposed graph to pin feedback
        </span>
      </div>

      {/* Selected target indicator */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2">
        <div
          data-testid="portal-comment-target-pill"
          className="text-xs text-slate-300 flex items-center gap-2 min-w-0"
        >
          <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 font-mono text-[10px] text-cyan-300 shrink-0">
            {selectedTarget.targetType}
          </span>
          <span className="truncate font-medium">
            {selectedTarget.targetLabel ?? "Entire Change-Order Workflow"}
          </span>
        </div>
        {selectedTarget.targetType !== "WORKFLOW" && (
          <button
            type="button"
            data-testid="portal-comment-clear-target"
            onClick={onClearTarget}
            className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <input
          type="text"
          data-testid="portal-comment-author-input"
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          placeholder="Your Name / Role (e.g., Somchai - Product VP)"
          maxLength={80}
          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
        />
        <div className="flex gap-2">
          <textarea
            rows={2}
            data-testid="portal-comment-message-input"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ask a question about SLA, edge transition, or commercial impact..."
            maxLength={1000}
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 resize-none"
          />
          <button
            type="submit"
            disabled={
              isSubmitting ||
              authorName.trim().length < 2 ||
              message.trim().length < 2
            }
            data-testid="portal-comment-submit-btn"
            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition shrink-0 self-end"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Post</span>
          </button>
        </div>
      </form>

      <div
        data-testid="portal-comments-list"
        className="space-y-2 max-h-60 overflow-y-auto pr-1"
      >
        {comments.length === 0 ? (
          <p className="text-xs text-slate-500 italic py-2">
            No stakeholder comments recorded yet.
          </p>
        ) : (
          comments.map((comment) => (
            <div
              key={comment.id}
              className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-100 truncate">
                    {comment.authorName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                    {comment.targetType}
                    {comment.targetLabel ? `: ${comment.targetLabel}` : ""}
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">
                  {new Date(comment.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {comment.message}
              </p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export interface PortalDecisionAndAuditPanelProps {
  pkg: ClientReviewPackage;
  isSubmitting: boolean;
  onSubmitDecision: (input: {
    decision: ClientDecisionType;
    signerName: string;
    note?: string;
  }) => Promise<void>;
}

export function PortalDecisionAndAuditPanel({
  pkg,
  isSubmitting,
  onSubmitDecision,
}: PortalDecisionAndAuditPanelProps) {
  const [signerName, setSignerName] = useState("");
  const [decisionNote, setDecisionNote] = useState("");

  const isFinalized = pkg.status === "APPROVED" || pkg.status === "REJECTED";
  const auditEvents: ApprovalAuditEvent[] = pkg.auditEvents?.length
    ? pkg.auditEvents
    : (pkg.auditLog ?? []);

  const handleAction = async (decision: ClientDecisionType) => {
    if (signerName.trim().length < 2 || isFinalized || isSubmitting) return;
    await onSubmitDecision({
      decision,
      signerName: signerName.trim(),
      note: decisionNote.trim() || undefined,
    });
  };

  return (
    <div className="space-y-4">
      {/* Digital Sign-Off Panel */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">
            Executive Digital Sign-Off
          </h2>
        </div>

        {isFinalized ? (
          <div
            data-testid="portal-finalized-banner"
            className={`rounded-xl border p-4 space-y-2 ${
              pkg.status === "APPROVED"
                ? "border-emerald-500/40 bg-emerald-950/35 text-emerald-200"
                : "border-rose-500/40 bg-rose-950/35 text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              {pkg.status === "APPROVED" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400" />
              )}
              <span>
                Change Order {pkg.changeOrder.changeOrderNumber} is {pkg.status}
              </span>
            </div>
            <div className="text-xs space-y-1">
              <p>
                Signed By:{" "}
                <span className="font-semibold">
                  {pkg.clientSignatureName ??
                    pkg.decision?.signerName ??
                    "Authorized Signer"}
                </span>
              </p>
              {pkg.clientSignedAt && (
                <p className="font-mono text-[11px] opacity-85">
                  Timestamp: {new Date(pkg.clientSignedAt).toISOString()}
                </p>
              )}
              {(pkg.clientDecisionNote || pkg.decision?.note) && (
                <p className="italic opacity-90 pt-1">
                  &ldquo;{pkg.clientDecisionNote ?? pkg.decision?.note}&rdquo;
                </p>
              )}
            </div>
            <p className="text-[11px] opacity-80 pt-1">
              This sign-off is cryptographically sealed and immutable.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">
                Authorized Sponsor / Client Name
              </span>
              <input
                type="text"
                data-testid="client-signer-name-input"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Full Name (e.g., Arthit Wong - CTO)"
                maxLength={80}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">
                Sign-Off Remarks / Conditions (Optional)
              </span>
              <textarea
                rows={2}
                data-testid="client-decision-note-input"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Approved for Phase 2 sprint allocation..."
                maxLength={1000}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isSubmitting || signerName.trim().length < 2}
                data-testid="client-approve-co-btn"
                onClick={() => handleAction("APPROVED")}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition shadow-lg"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve &amp; Sign Change-Order</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || signerName.trim().length < 2}
                data-testid="client-reject-co-btn"
                onClick={() => handleAction("REJECTED")}
                className="py-2.5 px-3 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <XCircle className="w-4 h-4" />
                <span>Request Revision / Reject</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Immutable SHA-256 Audit Chain */}
      <section
        data-testid="portal-audit-chain"
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-400" />
          <h2 className="text-sm font-bold text-white">
            Tamper-Evident SHA-256 Audit Chain ({auditEvents.length})
          </h2>
        </div>
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {auditEvents.map((event) => {
            const digest = event.currentHash ?? event.eventHash ?? "";
            return (
              <div
                key={event.id}
                className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 space-y-1 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-indigo-300">
                    {event.eventType}
                  </span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(event.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-400">
                  <span>
                    {event.actorUserId} ({event.actorRole})
                  </span>
                  <span className="font-mono text-[10px] text-emerald-300/90">
                    sha256:{digest.slice(0, 14)}...
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
