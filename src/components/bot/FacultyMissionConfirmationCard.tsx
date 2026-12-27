"use client";
/**
 * FacultyMissionConfirmationCard — renders a mission change-set for faculty
 * review and confirmation inside the floating agent chat.
 *
 * Displays:
 *   - Operation being performed
 *   - Class, department, subject
 *   - Session/date/period where applicable
 *   - Affected students or records
 *   - Exact proposed changes
 *   - AI extraction and validation summary
 *   - Unresolved issues
 *   - Consequences of confirmation
 *   - Change-set version + hash
 *
 * Confirmation binds to the immutable change-set version + hash.
 */

import { useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Users,
  FileText,
  RefreshCw,
  Loader2,
  X,
  ChevronRight,
  Edit3,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useOptionalToast } from "@/components/ui/toast";

interface FacultyMissionConfirmationCardProps {
  missionId: string;
  changeSetId: string;
  changeSetVersion: number;
  changeHash: string;
  operationType: string;
  originalRequest: string;
  classLabel?: string | null;
  subjectCode?: string | null;
  subjectLabel?: string | null;
  sessionDate?: string | null;
  periodNumber?: number | null;
  affectedCount?: number | null;
  proposedChanges: Record<string, unknown>;
  validationResults: Record<string, unknown>;
  unresolvedIssues: string[];
  extractedSummary: string[];
  onConfirmed: (missionId: string) => void;
  onRejected: (missionId: string) => void;
  onCorrectionRequested: (missionId: string, note: string) => void;
  className?: string;
}

export function FacultyMissionConfirmationCard({
  missionId,
  changeSetId,
  changeSetVersion,
  changeHash,
  operationType,
  originalRequest,
  classLabel,
  subjectCode,
  subjectLabel,
  sessionDate,
  periodNumber,
  affectedCount,
  proposedChanges,
  validationResults,
  unresolvedIssues,
  extractedSummary,
  onConfirmed,
  onRejected,
  onCorrectionRequested,
  className = "",
}: FacultyMissionConfirmationCardProps) {
  const api = useApi();
  const toast = useOptionalToast();
  const [busy, setBusy] = useState(false);
  const [correctionNote, setCorrectionNote] = useState("");
  const [showCorrection, setShowCorrection] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await api.post("/api/faculty/ai/confirm", {
        mission_id: missionId,
        change_set_id: changeSetId,
        change_set_version: changeSetVersion,
        change_hash: changeHash,
      });
      if (!res.success) {
        toast?.addToast({
          message: res.error ?? "Confirmation failed.",
          variant: "error",
        });
        return;
      }
      toast?.addToast({
        message: "Operation confirmed. CEJOS will execute it now.",
        variant: "success",
      });
      onConfirmed(missionId);
    } catch {
      toast?.addToast({
        message: "Confirmation failed. Please try again.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const reject = () => {
    onRejected(missionId);
  };

  const requestCorrection = async () => {
    if (!correctionNote.trim()) return;
    setBusy(true);
    try {
      // Call the correction endpoint via the agent
      const res = await api.post("/api/faculty/ai/mission/" + missionId + "/correction", {
        correction_note: correctionNote,
      });
      if (!res.success) {
        toast?.addToast({ message: res.error ?? "Failed to request correction.", variant: "error" });
        return;
      }
      toast?.addToast({ message: "Correction requested. AI will revise the proposal.", variant: "success" });
      onCorrectionRequested(missionId, correctionNote);
    } catch {
      toast?.addToast({ message: "Failed to request correction.", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const validations = Object.entries(validationResults).map(([key, value]) => ({
    key,
    passed: Boolean((value as { passed?: boolean })?.passed ?? true),
    message: (value as { message?: string })?.message ?? key,
  }));

  return (
    <section
      className={`mt-4 mb-6 rounded-xl border border-amber-200/60 bg-amber-50/40 p-4 shadow-sm ${className}`}
      role="region"
      aria-labelledby="mission-confirm-title"
    >
      <div className="flex items-start gap-3 mb-3">
        <AlertTriangle className="size-5 text-amber-400 shrink-0" aria-hidden="true" />
        <div className="flex-1">
          <h3 id="mission-confirm-title" className="text-sm font-semibold text-text-primary">
            Review Proposed Operation
          </h3>
          <p className="text-xs text-text-secondary">
            {operationType.replace(/_/g, " ")} · Change-set v{changeSetVersion}
          </p>
        </div>
      </div>

      {/* Original request */}
      <div className="mb-3">
        <p className="text-[10px] font-semibold text-text-muted uppercase tracking-tighter mb-1">
          Your Request
        </p>
        <p className="text-xs text-text-primary">{originalRequest}</p>
      </div>

      {/* Context strip */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-white text-[10px]">
          <Users className="size-3.5 text-text-muted" aria-hidden="true" />
          <span className="text-text-primary">{classLabel ?? "\u2014"}</span>
        </div>
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-white text-[10px]">
          <FileText className="size-3.5 text-text-muted" aria-hidden="true" />
          <span className="text-text-primary">
            {subjectCode ?? "\u2014"} {subjectLabel ? `\u00b7 ${subjectLabel}` : ""}
          </span>
        </div>
        {sessionDate && (
          <div className="col-span-2 flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-white text-[10px]">
            <Clock className="size-3.5 text-text-muted" aria-hidden="true" />
            <span className="text-text-primary">
              {sessionDate} {"\u00b7"} P{periodNumber ?? "\u2014"} {"\u00b7"} Attendance not yet confirmed
            </span>
          </div>
        )}
      </div>

      {/* Affected count */}
      {affectedCount !== null && affectedCount !== undefined && (
        <div className="mb-3">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-tighter mb-1">
            Affected Records
          </p>
          <p className="text-xs font-medium text-text-primary">
            {affectedCount} student record(s) will be updated.
          </p>
        </div>
      )}

      {/* Proposed changes */}
      <div className="mb-3">
        <p className="text-[10px] font-semibold text-text-muted uppercase tracking-tighter mb-1">
          Proposed Changes
        </p>
        <div className="rounded-lg border border-border bg-white p-2.5 text-[10px] overflow-x-auto">
          <pre className="text-text-secondary whitespace-pre-wrap break-all font-mono">
            {JSON.stringify(proposedChanges, null, 2)}
          </pre>
        </div>
      </div>

      {/* Validation results */}
      {validations.length > 0 && (
        <div className="mb-3">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-tighter mb-1">
            AI Validation Summary
          </p>
          <ul className="space-y-1 text-[10px]">
            {validations.map((v, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {v.passed ? (
                  <CheckCircle2 className="size-3.5 text-action-success" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-3.5 text-action-warning" aria-hidden="true" />
                )}
                <span className={`text-text-secondary ${v.passed ? "" : "text-action-warning"}`}>
                  {v.message}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Extracted summary */}
      {extractedSummary.length > 0 && (
        <div className="mb-3">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-tighter mb-1">
            What Was Extracted
          </p>
          <ul className="space-y-1 text-[10px] text-text-secondary">
            {extractedSummary.map((s, i) => (
              <li key={i}>• {s}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Unresolved issues */}
      {unresolvedIssues.length > 0 && (
        <div className="mb-3">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-tighter mb-1">
            ⚠ Unresolved — Needs Your Input
          </p>
          <ul className="space-y-1 text-[10px] text-action-warning">
            {unresolvedIssues.map((s, i) => (
              <li key={i}>• {s}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Confirmation warning */}
      <div className="mb-3 p-2.5 rounded-lg border border-amber-100 bg-amber-50 text-[10px] text-amber-800">
        <span className="font-semibold">Confirming binds your identity to change-set v{changeSetVersion}.</span>{" "}
        Once confirmed, CEJOS executes the change. A modification to this
        change-set invalidates this authorization and requires re-confirmation.
      </div>

      {/* Action buttons */}
      <div className="flex flex-col sm:flex-row gap-2 pt-3">
        {showCorrection ? (
          <>
            <textarea
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              placeholder="What should the AI revise?"
              className="w-full h-16 rounded-md border border-border p-2 text-[10px] focus:ring-1 focus:ring-action-primary"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={requestCorrection}
                disabled={busy || !correctionNote.trim()}
                className="flex-1 inline-flex items-center gap-1 rounded-md bg-action-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 transition"
              >
                {busy ? <Loader2 className="size-3.5" /> : "Request Revision"}
              </button>
              <button
                type="button"
                onClick={() => setShowCorrection(false)}
                className="flex-1 inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-elevated transition"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setShowCorrection(true)}
              className="flex-1 inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-elevated transition"
            >
              <Edit3 className="size-3.5" aria-hidden="true" />
              Request Revision
            </button>
            <button
              type="button"
              onClick={reject}
              className="flex-1 inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs font-semibold text-text-secondary hover:bg-bg-elevated transition"
            >
              <X className="size-3.5" aria-hidden="true" />
              Reject
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={busy}
              className="flex-1 inline-flex items-center gap-1 rounded-md bg-action-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 transition"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
              Confirm &amp; Execute
            </button>
          </>
        )}
      </div>
    </section>
  );
}
