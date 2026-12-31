"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useEffect, useState } from "react";

import React from "react";
import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { useAuthStore } from "@/stores/authStore";

import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PermissionList } from "@/components/approver/PermissionList";
import { CalendarDays, Loader2, Send, X } from "lucide-react";

/**
 * Staff leave request form — submits a staff_leave ticket through
 * POST /api/permissions. The ticket enters the HOD → VP → Principal
 * approval chain. The requester only sees their own pending tickets on
 * this page; the approvers see the queue in their inboxes.
 */
function StaffLeaveRequestForm() {
  const { token } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("casual_leave");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !fromDate || !toDate) return;
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/permissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workflowType: "staff_leave",
          reason,
          description: description || undefined,
          fromDate: new Date(fromDate).toISOString(),
          toDate: new Date(toDate).toISOString(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setResult({ ok: true, msg: `Ticket ${json.data?.ticket_number ?? json.data?.ticketNumber ?? ""} submitted — pending HOD approval.` });
        setDescription("");
        setOpen(false);
      } else {
        setResult({ ok: false, msg: json.error?.message ?? json.error ?? "Submission failed." });
      }
    } catch (err) {
      setResult({ ok: false, msg: err instanceof Error ? err.message : "Network error." });
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2.5 min-h-[2.75rem] text-sm font-semibold text-white hover:bg-action-primary-hover transition-colors"
      >
        <Send className="w-4 h-4" />
        Request Leave
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-bg-elevated p-4 sm:p-5 max-w-lg">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-action-info" />
          New Leave Request
        </h2>
        <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-bg-tertiary text-text-muted">
          <X className="w-4 h-4" />
        </button>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="text-xs font-medium text-text-muted block mb-1">Reason</label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-action-info/40"
          >
            <option value="casual_leave">Casual Leave</option>
            <option value="sick_leave">Sick / Medical Leave</option>
            <option value="study_leave">Study / Conference Leave</option>
            <option value="emergency">Emergency Leave</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-text-muted block mb-1">From</label>
            <input
              type="date"
              required
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-action-info/40"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-text-muted block mb-1">To</label>
            <input
              type="date"
              required
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-action-info/40"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-text-muted block mb-1">Notes (optional)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Brief reason, supporting details…"
            className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-action-info/40 resize-none"
          />
        </div>
        {result && (
          <p className={`text-xs rounded-lg px-3 py-2 ${result.ok ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"}`}>
            {result.msg}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting || !fromDate || !toDate}
          className="flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 transition-colors"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Submit Leave Request
        </button>
      </form>
    </div>
  );
}

function StaffLeavesInner() {
  return (
    <div className="p-4 sm:p-6 md:p-4 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      <ContextSituationBar
        roleLabel="Campus Staff"
        purpose="Submit, approve, or track teaching and non-teaching staff leave applications."
        why="Formal leave applications ensure administrative staffing cover and maintain institutional attendance compliance."
        contextLabel="Leave Permission Management"
        statusTone="info"
        statusSummary="Manage staff leave submissions, track multi-level approvals, and review leave records."
        primaryAction={{ label: "Request Status", href: "/staff/request-status" }}
        secondaryAction={{ label: "My Day", href: "/staff/my-day" }}
      />
      <StaffLeaveRequestForm />
      <WidgetBoundary title="Staff Leave Requests">
        <PermissionList
          workflowType="staff_leave"
          title="Staff Leave Requests"
          subtitle="Manage teaching and non-teaching staff leave permissions"
        />
      </WidgetBoundary>

    </div>
  );
}
export default function StaffLeavesPage() {
  return (
    <AuthGuard allowedRoles={['staff', 'admin', 'sysadmin']}>
      <Suspense fallback={<PageLoading />}>
        <StaffLeavesInner />
      </Suspense>
    <DrillDownNav links={[
  { href: "/staff", label: "My Day" },
  { href: "/staff/my-day", label: "My Day" },
  { href: "/staff/assigned-tasks", label: "Tasks" },
  { href: "/staff/duties", label: "Duties" },
  { href: "/staff/leaves", label: "Leaves" }
]} />
</AuthGuard>
  );
}
