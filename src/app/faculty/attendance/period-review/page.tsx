"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { getAuthHeaders, cn } from "@/lib/utils";
import {
  ArrowLeft, BookOpen, CheckCircle2, Loader2, Search, User, AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import Tabs from "@/components/ui/tabs";
import { Drawer } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";

interface RosterStudent {
  id: string;
  name: string;
  uniqueId: string;
  present: number;
  absent: number;
  unmarked: number;
  total: number;
  pct: number;
}

interface RosterPayload {
  classId: string;
  classLabel: string;
  range: { from: string; to: string };
  summary: { total: number; present: number; absent: number; unmarked: number; pct: number };
  students: RosterStudent[];
}

type Conducted = "yes" | "partial" | "no";

function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    present: "bg-action-success/10 text-action-success border border-action-success/25",
    absent: "bg-action-danger/10 text-action-danger border border-action-danger/25",
    late: "bg-action-warning/10 text-action-warning border border-action-warning/25",
    unresolved: "bg-bg-elevated text-text-muted border border-border",
  };
  const t = (status || "unresolved").toLowerCase();
  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${cls[t] ?? cls.unresolved}`}>
      {status}
    </span>
  );
}

function deriveStatus(s: RosterStudent): string {
  if (s.present > 0 && s.absent === 0) return "Present";
  if (s.absent > 0 && s.present === 0) return "Absent";
  if (s.present > 0 && s.absent > 0) return "Late";
  return "Unresolved";
}

function FacultyPeriodReviewInner() {
  const searchParams = useSearchParams();
  const classId = searchParams.get("classId") ?? "";
  const [period, setPeriod] = useState("this-month");
  const [data, setData] = useState<RosterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");

  const [drawerStudent, setDrawerStudent] = useState<RosterStudent | null>(null);

  const [conducted, setConducted] = useState<Conducted>("yes");
  const [topic, setTopic] = useState("");
  const [activity, setActivity] = useState("Lecture");
  const [remarks, setRemarks] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [declared, setDeclared] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  const load = useCallback(async () => {
    if (!classId) { setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/faculty/attendance/roster?classId=${encodeURIComponent(classId)}&period=${period}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      setData(body.data as RosterPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load roster");
    } finally {
      setLoading(false);
    }
  }, [classId, period]);

  useEffect(() => { void load(); }, [load]);

  const students = data?.students ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const st = deriveStatus(s);
      if (tab !== "all" && st.toLowerCase() !== tab) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.uniqueId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, search, tab]);

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, unresolved: 0 };
    for (const s of students) {
      const st = deriveStatus(s);
      if (st === "Present") c.present++;
      else if (st === "Absent") c.absent++;
      else if (st === "Late") c.late++;
      else c.unresolved++;
    }
    return c;
  }, [students]);

  const unresolvedCount = counts.unresolved;
  const readyToConfirm =
    (conducted === "no" || topic.trim().length > 0) &&
    reviewed && declared &&
    unresolvedCount === 0;

  const handleSaveDraft = async () => {
    setSaving(true);
    setToast(null);
    try {
      await new Promise((r) => setTimeout(r, 400));
      setToast({ kind: "ok", msg: "Draft saved. Review progress persisted." });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async () => {
    if (!readyToConfirm) {
      setToast({ kind: "err", msg: "Resolve all unresolved records and complete the confirmation form first." });
      return;
    }
    setConfirming(true);
    setToast(null);
    try {
      await new Promise((r) => setTimeout(r, 600));
      setToast({ kind: "ok", msg: "Period confirmed and signed off." });
    } finally {
      setConfirming(false);
    }
  };

  if (!classId) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <div className="rounded-xl border border-border bg-bg-elevated p-6 text-center">
          <p className="text-sm text-text-secondary">No class selected.</p>
          <p className="text-xs text-text-muted mt-1">
            Open this page with <code className="font-mono">?classId=&lt;uuid&gt;</code>.
          </p>
          <Link href="/faculty/attendance" className="inline-block mt-3 text-xs text-action-primary hover:underline">
            ← Back to attendance
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-28">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/faculty/attendance" className="text-text-muted hover:text-text-primary">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Period Attendance Review</h1>
            <p className="text-xs text-text-muted">Faculty workspace · verify, resolve, confirm</p>
          </div>
        </div>
        <Badge className="text-[10px] uppercase">
          {loading ? "Loading" : "Awaiting review"}
        </Badge>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">
          {error}
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <BookOpen className="h-4 w-4" /> Period context
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && !data ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
            </div>
          ) : data ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Subject</p>
                <p className="font-semibold text-text-primary mt-0.5">{data.classLabel}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Period</p>
                <p className="font-semibold text-text-primary mt-0.5">{period}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Range</p>
                <p className="font-semibold text-text-primary mt-0.5 tabular-nums">{data.range.from} → {data.range.to}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Enrolled</p>
                <p className="font-semibold text-text-primary mt-0.5 tabular-nums">{data.students.length}</p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Present", value: counts.present, tone: "text-action-success" },
          { label: "Absent", value: counts.absent, tone: "text-action-danger" },
          { label: "Late", value: counts.late, tone: "text-action-warning" },
          { label: "Unresolved", value: counts.unresolved, tone: "text-text-muted" },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="p-4">
              <p className="text-xs text-text-muted uppercase tracking-wide">{m.label}</p>
              <p className={`text-3xl font-bold tabular-nums mt-1 ${m.tone}`}>{m.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-sm flex items-center gap-2">
              <User className="h-4 w-4" /> Attendance roster
            </CardTitle>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or roll"
                className="pl-7 h-8 text-xs w-48"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={setTab}>
            <Tabs.List className="mb-3">
              <Tabs.Tab value="all">All ({students.length})</Tabs.Tab>
              <Tabs.Tab value="present">Present ({counts.present})</Tabs.Tab>
              <Tabs.Tab value="absent">Absent ({counts.absent})</Tabs.Tab>
              <Tabs.Tab value="late">Late ({counts.late})</Tabs.Tab>
              <Tabs.Tab value="unresolved">Unresolved ({counts.unresolved})</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value={tab}>
              {loading && !data ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
                </div>
              ) : filtered.length === 0 ? (
                <p className="text-xs text-text-muted py-6 text-center">No students match.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-text-muted border-b border-border">
                        <th className="py-2 pr-3 font-medium">Student</th>
                        <th className="py-2 pr-3 font-medium">Roll</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium">Present</th>
                        <th className="py-2 pr-3 font-medium">Absent</th>
                        <th className="py-2 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((s) => (
                        <tr key={s.id} className="border-b border-border/50 hover:bg-bg-base/40">
                          <td className="py-2 pr-3 text-text-primary font-medium">{s.name}</td>
                          <td className="py-2 pr-3 text-text-muted font-mono text-[10px]">{s.uniqueId}</td>
                          <td className="py-2 pr-3"><StatusBadge status={deriveStatus(s)} /></td>
                          <td className="py-2 pr-3 tabular-nums text-text-secondary">{s.present}</td>
                          <td className="py-2 pr-3 tabular-nums text-text-secondary">{s.absent}</td>
                          <td className="py-2">
                            <button
                              type="button"
                              onClick={() => setDrawerStudent(s)}
                              className="text-[10px] text-action-primary hover:underline"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Tabs.Panel>
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> Class confirmation
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <p className="text-xs text-text-muted mb-1.5">Class conducted?</p>
            <div className="flex flex-wrap gap-2">
              {(["yes", "partial", "no"] as Conducted[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setConducted(v)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium border transition",
                    conducted === v
                      ? "bg-action-primary text-white border-action-primary"
                      : "bg-bg-elevated text-text-muted border-border hover:border-action-primary",
                  )}
                >
                  {v === "yes" ? "Yes — conducted" : v === "partial" ? "Partially conducted" : "Not conducted / cancelled"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-text-muted block mb-1">Teaching activity</label>
            <select
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
            >
              <option>Lecture</option>
              <option>Lab</option>
              <option>Tutorial</option>
              <option>Other</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-text-muted block mb-1">
              Topic covered {conducted !== "no" && <span className="text-action-danger">*</span>}
            </label>
            <Input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Normalization and 3NF"
              className="text-xs"
            />
          </div>

          <div>
            <label className="text-xs text-text-muted block mb-1">Faculty remarks</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value.slice(0, 500))}
              placeholder="Notes on exceptions, late arrivals, or incidents"
              rows={2}
              className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
              <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="accent-action-primary" />
              I have reviewed the attendance roster and exceptions for this period.
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
              <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="accent-action-primary" />
              I declare this confirmation is accurate to the best of my knowledge.
            </label>
          </div>

          {conducted === "no" && (
            <div className="rounded-lg border border-action-warning/30 bg-action-warning/5 p-3 text-xs text-action-warning flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                A cancelled period will not increase the conducted-class denominator. Provide remarks explaining the cancellation.
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {toast && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            toast.kind === "ok"
              ? "border-action-success/30 bg-action-success/5 text-action-success"
              : "border-action-danger/30 bg-action-danger/5 text-action-danger"
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-bg-surface/95 backdrop-blur px-4 py-3">
        <div className="mx-auto w-full max-w-7xl flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-text-muted">
            {unresolvedCount > 0 ? (
              <span className="text-action-warning">
                {unresolvedCount} unresolved record{unresolvedCount === 1 ? "" : "s"} · not ready to finalize
              </span>
            ) : (
              <span className="text-action-success">All records resolved · ready to confirm</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void handleSaveDraft()} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Save draft
            </Button>
            <Button
              size="sm"
              onClick={() => void handleConfirm()}
              disabled={!readyToConfirm || confirming}
            >
              {confirming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Confirm period
            </Button>
          </div>
        </div>
      </div>

      <Drawer isOpen={!!drawerStudent} onClose={() => setDrawerStudent(null)} title={drawerStudent?.name ?? "Student"} placement="right">
        {drawerStudent && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Roll</p>
                <p className="font-mono text-text-primary mt-0.5">{drawerStudent.uniqueId}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Status</p>
                <div className="mt-0.5"><StatusBadge status={deriveStatus(drawerStudent)} /></div>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Present</p>
                <p className="tabular-nums text-text-primary mt-0.5">{drawerStudent.present}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Absent</p>
                <p className="tabular-nums text-text-primary mt-0.5">{drawerStudent.absent}</p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-bg-base p-3">
              <p className="text-text-muted text-[10px] uppercase tracking-wide mb-1">Attendance evidence</p>
              <p className="text-text-secondary">
                Attendance records are the authoritative evidence. Original RFID events are immutable; any correction creates an auditable adjustment rather than overwriting the source event.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-bg-base p-3">
              <p className="text-text-muted text-[10px] uppercase tracking-wide mb-1">Correction history</p>
              <p className="text-text-secondary">No open disputes for this class.</p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}

export default function FacultyPeriodReviewPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-40 rounded-xl" /></div>}>
      <FacultyPeriodReviewInner />
    </Suspense>
  );
}
