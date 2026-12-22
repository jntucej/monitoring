"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AlertCircle } from "lucide-react";
// src/app/(student)/student/class-requests/page.tsx
// Student portal: "Raise a request" picker + "My requests" + coordinator card.
// All mutations go through the API routes (the kernel boundary).

import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

const CATEGORIES = [
  { code: "ACADEMIC", label: "Academic", icon: "📚" },
  { code: "ATTENDANCE", label: "Attendance", icon: "🕐" },
  { code: "EXAM", label: "Examination", icon: "📝" },
  { code: "TIMETABLE", label: "Timetable", icon: "📅" },
  { code: "ROOM", label: "Room / Lab", icon: "🏫" },
  { code: "FACULTY", label: "Faculty concern", icon: "👨‍🏫" },
  { code: "SUGGESTION", label: "Suggestion", icon: "💡" },
  { code: "URGENT", label: "Urgent", icon: "🚨" },
] as const;

interface MyRequest {
  id: string;
  category_code: string;
  title: string;
  priority: string;
  status: string;
  assigned_role: string | null;
  class: string;
  created_at: string;
  resolved_at: string | null;
  sla_due_at: string | null;
  decision_required: string | null;
  decision_recommendation: string | null;
}

export default function StudentClassRequestsPage() {
  const user = useAuthStore(s => s.user);
  const [requests, setRequests] = useState<MyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Raise form
  const [category, setCategory] = useState<string>("ACADEMIC");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [classId, setClassId] = useState<string | null>(null);
  const [classError, setClassError] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Resolve the student's class (uuid) from their department code.
  const loadClass = useCallback(async () => {
    if (!user?.id || !user.departmentId) return;
    try {
      const res = await fetch("/api/students/me/class", { headers: getAuthHeaders(), cache: "no-store" });
      const d = await res.json();
      if (d?.classId) {
        setClassId(d.classId);
        setClassError(null);
      } else {
        setClassError("Could not resolve your class — try refreshing.");
      }
    } catch {
      setClassError("Could not resolve your class — try refreshing.");
    }
  }, [user?.id, user?.departmentId]);

  useEffect(() => {
    void loadClass();
  }, [loadClass]);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/class-requests", { headers: getAuthHeaders(), cache: "no-store" });
      const data = await res.json();
      if (data.success) setRequests((data.data ?? []) as MyRequest[]);
      else setLoadError(data.error?.message ?? "Failed to load requests.");
    } catch {
      setLoadError("Network error — unable to load your requests.");
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { void load(); }, [load]);

  async function raise(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.id || !classId) { setMsg({ ok: false, text: "Your class could not be resolved — try again later." }); return; }
    setMsg(null); setSubmitting(true);
    try {
      const res = await fetch("/api/class-requests", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ classId, category, title, body, priority: category === "URGENT" ? "urgent" : "normal", anonymous }),
      });
      const data = await res.json();
      if (data.success) {
        setMsg({ ok: true, text: "Request raised — routed to the responsible office." });
        setTitle(""); setBody(""); setAnonymous(false);
        void load();
      } else {
        setMsg({ ok: false, text: data.error?.message ?? "Could not raise the request." });
      }
    } catch {
      setMsg({ ok: false, text: "Network error — try again." });
    }
    setSubmitting(false);
  }

  return (
    <div className="space-y-6 p-2.5 sm:p-4 max-w-3xl mx-auto">
      <header>
        <h1 className="text-lg font-bold text-text-primary">Class requests</h1>
        <p className="text-xs text-text-muted mt-1">
          Raise a concern and it routes automatically to the right office. Urgent items page the HOD directly. You may keep it anonymous.
        </p>
      </header>

      <ContextSituationBar
        roleLabel="Student"
        purpose="Submit academic, timetable, and classroom concerns directly to departmental coordinators"
        contextLabel="Class & Academic Petitions"
        severity={requests.some((r) => r.status === "escalated" || r.priority === "urgent") ? "warn" : "info"}
        statusPill={
          loading
            ? "Loading…"
            : loadError
              ? "Load error"
              : requests.length > 0
                ? `${requests.length} total (${requests.filter((r) => r.status === "open" || r.status === "in_progress").length} active)`
                : "No requests"
        }
        statusSummary="Raise academic or classroom issues that automatically route to your class representative and faculty."
        why="Category selections dictate automatic routing to your HOD, lab in-charge, or CR to resolve batch-wide issues."
        primaryAction={{ label: "Coordinator Portal", href: "/student/coordinator" }}
        secondaryAction={{ label: "General Complaints", href: "/student/complaints" }}
      />

      {classError && !classId && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          <span>{classError}</span>
          <button
            onClick={() => void loadClass()}
            className="ml-auto underline underline-offset-2 hover:text-amber-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* Raise a request */}
      <section className="surface-card p-2.5 space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Raise a request</h2>
        <div className="grid grid-cols-4 gap-1.5">
          {CATEGORIES.map(c => (
            <button
              key={c.code}
              type="button"
              onClick={() => setCategory(c.code)}
              className={`flex flex-col items-center gap-1 p-2 text-center transition ${
                category === c.code
                  ? "border-action-primary bg-action-primary/10"
                  : "border-border bg-bg-base hover:border-text-muted"
              }`}
            >
              <span className="text-lg">{c.icon}</span>
              <span className="text-[10px] font-medium text-text-secondary leading-tight">{c.label}</span>
            </button>
          ))}
        </div>
        <form onSubmit={raise} className="space-y-2.5">
          <label htmlFor="request-title" className="block text-xs font-medium text-text-muted">
            Short title
          </label>
          <input
            id="request-title"
            value={title}
            onChange={e => setTitle(e.target.value)}
            maxLength={120}
            required
            aria-required="true"
            placeholder="Short title (max 120 chars)"
            className="surface-card w-full p-2 bg-bg-base text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
          <label htmlFor="request-body" className="block text-xs font-medium text-text-muted">
            Details
          </label>
          <textarea
            id="request-body"
            value={body}
            onChange={e => setBody(e.target.value)}
            rows={2}
            placeholder="Details (optional)"
            className="surface-card w-full p-2 bg-bg-base text-sm text-text-primary resize-none focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={e => setAnonymous(e.target.checked)}
              className="rounded border-border"
            />
            Keep anonymous (your name/ID is not visible to the person who handles it)
          </label>
          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="w-full rounded-lg bg-action-primary text-white text-sm font-semibold py-2 disabled:opacity-40"
          >
            {submitting ? "Raising…" : "Raise request"}
          </button>
        </form>
        {msg && (
          <p className={`text-xs font-medium ${msg.ok ? "text-action-success" : "text-action-danger"}`}>{msg.text}</p>
        )}
      </section>

      {/* My requests */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">My requests</h2>
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-text-muted animate-pulse">
            <div className="h-3 w-3 rounded-full border-2 border-t-current animate-spin" />
            Loading…
          </div>
        ) : loadError ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{loadError}</span>
            <button
              onClick={() => void load()}
              className="ml-auto underline underline-offset-2 hover:text-amber-900"
            >
              Retry
            </button>
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-border bg-bg-sunken p-4 text-center">
            <p className="text-xs text-text-muted italic">No requests yet.</p>
            <p className="text-[10px] text-text-muted mt-1">
              Raise your first request above — it routes automatically to your coordinator.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {requests.map(r => (
              <li key={r.id} className="surface-card p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-text-primary truncate">{r.title}</span>
                  <StatusPill status={r.status} />
                </div>
                <div className="flex items-center gap-2 text-[10px] text-text-muted">
                  <span>{CATEGORIES.find(c => c.code === r.category_code)?.icon} {r.category_code}</span>
                  {r.priority === "urgent" && <span className="text-action-warning font-semibold">URGENT</span>}
                  {r.assigned_role && <span>→ {r.assigned_role}</span>}
                  <span className="ml-auto">{new Date(r.created_at).toLocaleDateString("en-IN")}</span>
                </div>
                <Lifecycle status={r} />
                {r.decision_required && (
                  <div className="rounded-md bg-action-primary/5 border border-action-primary/20 p-2 text-[11px]">
                    <p className="text-text-secondary"><span className="font-semibold">Decision requested:</span> {r.decision_required}</p>
                    {r.decision_recommendation && <p className="text-text-muted mt-0.5">Recommendation: {r.decision_recommendation}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    open: "bg-action-info/10 text-action-info border-action-info/30",
    in_progress: "bg-action-warning/10 text-action-warning border-action-warning/30",
    waiting_for_student: "bg-action-primary/10 text-action-primary border-action-primary/30",
    escalated: "bg-action-danger/10 text-action-danger border-action-danger/30",
    rejected: "bg-action-danger/10 text-action-danger border-action-danger/30",
    resolved: "bg-action-success/10 text-action-success border-action-success/30",
    closed: "bg-text-muted/10 text-text-muted border-border",
  };
  const label: Record<string, string> = {
    open: "Open", in_progress: "In progress", waiting_for_student: "Waiting on you",
    escalated: "Escalated", rejected: "Rejected", resolved: "Resolved", closed: "Closed",
  };
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${map[status] ?? map.open}`}>
      {label[status] ?? status}
    </span>
  );
}

// P11 — escalation visibility: a compact lifecycle stepper + the response-SLA
// countdown, so a student never has to ask "did you see my message?".
function Lifecycle({ status: r }: { status: MyRequest }) {
  const steps = [
    { key: "open", label: "Submitted" },
    { key: "in_progress", label: "In progress" },
    { key: "resolved", label: "Resolved" },
  ];
  const activeIdx =
    r.status === "open" ? 0 :
    r.status === "in_progress" || r.status === "waiting_for_student" ? 1 :
    ["resolved", "closed", "rejected"].includes(r.status) ? 2 :
    r.status === "escalated" ? 2 : 0;
  const terminal = ["resolved", "closed", "rejected"].includes(r.status);
  const slaMs = r.sla_due_at ? new Date(r.sla_due_at).getTime() - Date.now() : null;
  const slaLabel =
    slaMs == null ? "" :
    slaMs > 0 ? `${Math.max(1, Math.round(slaMs / 3600000))}h SLA left` : "SLA breached — escalated";
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        {steps.map((s, i) => (
          <div key={s.key} className="flex items-center gap-1 flex-1 min-w-0">
            <span className={`h-1.5 w-1.5 rounded-full ${i <= activeIdx ? "bg-action-primary" : "bg-border"}`} />
            <span className={`text-[9px] truncate ${i <= activeIdx ? "text-text-secondary" : "text-text-muted"}`}>{s.label}</span>
            {i < steps.length - 1 && <span className={`h-px flex-1 ${i < activeIdx ? "bg-action-primary/40" : "bg-border"}`} />}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 text-[10px] text-text-muted">
        {r.assigned_role && <span>Owner: <span className="text-text-secondary">{r.assigned_role}</span></span>}
        {slaLabel && !terminal && <span className={slaMs! < 0 ? "text-action-danger font-semibold" : ""}>{slaLabel}</span>}
        {r.status === "escalated" && <span className="text-action-danger font-medium">↑ escalated for a decision</span>}
        {r.status === "waiting_for_student" && <span className="text-action-primary font-medium">Action needed from you</span>}
      </div>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
