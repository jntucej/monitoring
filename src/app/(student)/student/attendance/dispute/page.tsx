// src/app/(student)/student/attendance/dispute/page.tsx
//
// Student — file an attendance dispute ("I was present" / "mark was wrong").
// Creates a row in attendance_disputes.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Loader2, Send } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function StudentAttendanceDisputePage() {
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");
  // Edit pillar (2): the exact corrected mark the student wants on file.
  const [correctedMark, setCorrectedMark] = useState<"" | "present" | "absent">("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !reason.trim()) return;

    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/student/attendance/dispute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, reason: reason.trim(), evidence: evidence.trim() || undefined, corrected_mark: correctedMark || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success) {
        setResult({ ok: true, message: "Dispute filed. The faculty will review it." });
        setDate("");
        setReason("");
        setEvidence("");
        setCorrectedMark("");
      } else {
        setResult({ ok: false, message: json?.error?.message ?? json?.error ?? "Failed to file dispute." });
      }
    } catch {
      setResult({ ok: false, message: "Network error. Try again." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6 space-y-5">
      <ContextSituationBar
        roleLabel="Student"
        purpose="File an attendance dispute if you were present but marked absent by mistake"
        contextLabel="File attendance dispute"
        statusSummary="Submit date, reason, and optional evidence. Faculty will review and update your record."
        why="Use this when your attendance mark does not match reality — e.g., you were present but not marked."
        primaryAction={{ label: "Session overview", href: "/student/session-overview" }}
        secondaryAction={{ label: "Attendance summary", href: "/student/attendance" }}
      />
      <div>
        <h1 className="text-lg font-bold text-text-primary">File attendance dispute</h1>
        <p className="text-xs text-text-muted mt-0.5">
          If your attendance was marked incorrectly, file a dispute here.
          The faculty will review and update your record.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2 space-y-0">
          <AlertTriangle className="w-4 h-4 text-action-warning" />
          <CardTitle className="text-sm font-medium">Dispute details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="dispute-date" className="block text-xs font-medium text-text-secondary mb-1.5">
                Date of the session
              </label>
              <Input
                id="dispute-date"
                type="date"
                value={date}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="dispute-reason" className="block text-xs font-medium text-text-secondary mb-1.5">
                Reason for dispute
              </label>
              <textarea
                id="dispute-reason"
                value={reason}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setReason(e.target.value)}
                placeholder="Explain why your attendance was marked incorrectly…"
                className="w-full rounded-md border border-border bg-bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary resize-none h-24"
                required
              />
            </div>
            <div>
              <label htmlFor="dispute-corrected-mark" className="block text-xs font-medium text-text-secondary mb-1.5">
                Corrected mark (optional)
              </label>
              <select
                id="dispute-corrected-mark"
                value={correctedMark}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setCorrectedMark(e.target.value as "" | "present" | "absent")
                }
                className="w-full rounded-md border border-border bg-bg-surface px-3 py-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-action-primary"
              >
                <option value="">Not specified</option>
                <option value="present">I was present</option>
                <option value="absent">I was absent</option>
              </select>
              <p className="text-[10px] text-text-muted mt-1">
                Optional. If set, the reviewer sees exactly which mark to apply.
              </p>
            </div>
            <div>
              <label htmlFor="dispute-evidence" className="block text-xs font-medium text-text-secondary mb-1.5">
                Evidence (optional)
              </label>
              <textarea
                id="dispute-evidence"
                value={evidence}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setEvidence(e.target.value)}
                placeholder="Any supporting evidence (e.g., gate entry log, screenshot link)…"
                className="w-full rounded-md border border-border bg-bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary resize-none h-16"
              />
            </div>
            <Button
              type="submit"
              disabled={submitting || !date || !reason.trim()}
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  File dispute
                </>
              )}
            </Button>
            {result && (
              <p
                className={
                  "text-xs " + (result.ok ? "text-action-success" : "text-action-danger")
                }
              >
                {result.ok && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />}
                {result.message}
              </p>
            )}
          </form>
        </CardContent>
      </Card>
      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/student/session-overview" className="text-xs text-action-primary underline">Session overview →</Link>
        <Link href="/student/session-distribution" className="text-xs text-action-primary underline">Session distribution →</Link>
        <Link href="/student/attendance" className="text-xs text-action-primary underline">Attendance summary →</Link>
        <Link href="/student/academics" className="text-xs text-action-primary underline">Academic command centre →</Link>
      </div>      <DrillDownNav links={[
  { href: "/student/academics", label: "Academics" },
  { href: "/student/attendance", label: "Attendance" },
  { href: "/student/session-overview", label: "Session Overview" },
  { href: "/student/session-distribution", label: "Distribution" },
  { href: "/student/attendance/dispute", label: "Dispute" },
]} />

    </div>
  );
}