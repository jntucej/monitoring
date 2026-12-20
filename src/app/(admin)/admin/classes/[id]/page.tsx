"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, use, useEffect, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";
import { DataTable } from "@/components/ui/DataTable";
import { CheckSquare, Square, Loader2, Users, Vote, Clock, Inbox } from "lucide-react";

interface StudentRow {
  id: string;
  name: string;
  roll: string;
  year: number | null;
  section: string | null;
}

function ClassRosterInner({ classId }: { classId: string }) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkYear, setBulkYear] = useState("");
  const [bulkSection, setBulkSection] = useState("");
  const [saving, setSaving] = useState(false);

  // "What's happening in this class": live polls, open requests, CR status.
  interface PollLive {
    open: number;
    closed: number;
    votes: number;
    lastPollAt: string | null;
  }
  const [pollLive, setPollLive] = useState<PollLive | null>(null);
  const [openReqs, setOpenReqs] = useState<{ id: string; category_code: string; title: string; status: string }[]>([]);
  const [hasCR, setHasCR] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/students`, { headers: getAuthHeaders() });
        const json = await res.json().catch(() => ({ success: false, data: [] }));
        if (cancelled) return;
        const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.items) ? json.data.items : [];
        setStudents(rows.map((r: any) => ({
          id: r.id,
          name: r.name ?? r.fullName ?? "—",
          roll: r.roll ?? r.rollNumber ?? "—",
          year: r.year ?? null,
          section: r.section ?? null,
        })));
      } catch { /* silent */ }
      finally { if (!cancelled) setLoading(false); }
    }
    load();

    // Live activity for this class (admin lane: read-only "what's happening").
    async function loadLive() {
      try {
        const [pollsRes, reqsRes, crRes] = await Promise.all([
          fetch(`/api/class-polls?groupId=${encodeURIComponent(classId)}&includeVotes=1`, { headers: getAuthHeaders(), cache: "no-store" }),
          fetch(`/api/class-requests?classId=${encodeURIComponent(classId)}`, { headers: getAuthHeaders(), cache: "no-store" }),
          fetch(`/api/class-coordinators?classId=${encodeURIComponent(classId)}`, { headers: getAuthHeaders(), cache: "no-store" }),
        ]);
        const [pollsJson, reqsJson, crJson] = await Promise.all([pollsRes.json(), reqsRes.json(), crRes.json()]);
        if (cancelled) return;
        const p: PollLive = {
          open: 0,
          closed: 0,
          votes: 0,
          lastPollAt: null,
        };
        if (pollsJson?.success) {
          for (const poll of pollsJson.data?.polls ?? []) {
            if (poll.status === "open") p.open += 1;
            else p.closed += 1;
            p.votes += poll.totalVotes ?? 0;
            if (!p.lastPollAt || poll.createdAt > p.lastPollAt) p.lastPollAt = poll.createdAt;
          }
        }
        setPollLive(p);
        const reqRows = reqsJson?.success ? (Array.isArray(reqsJson.data) ? reqsJson.data : reqsJson.data?.items ?? []) : [];
        setOpenReqs(
          reqRows
            .filter((r: any) => ["open", "in_progress", "escalated"].includes(r.status))
            .slice(0, 20),
        );
        const crRows: any[] = crJson?.success ? (crJson.data ?? []) : [];
        setHasCR(crRows.length > 0);
      } catch {
        /* live lane is best-effort */
      }
    }
    loadLive();
    return () => { cancelled = true; };
  }, [classId]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === students.length) setSelected(new Set());
    else setSelected(new Set(students.map((s) => s.id)));
  };

  const handleBulkAssign = async () => {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        Array.from(selected).map((id) => {
          const body: Record<string, unknown> = {};
          if (bulkYear.trim()) body.year = Number(bulkYear);
          if (bulkSection.trim()) body.section = bulkSection.trim();
          return fetch(`/api/students/${encodeURIComponent(id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", ...getAuthHeaders() },
            body: JSON.stringify(body),
          });
        })
      );
      setSelected(new Set());
      // reload
      const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/students`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => ({ success: false, data: [] }));
      const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.items) ? json.data.items : [];
      setStudents(rows.map((r: any) => ({
        id: r.id,
        name: r.name ?? r.fullName ?? "—",
        roll: r.roll ?? r.rollNumber ?? "—",
        year: r.year ?? null,
        section: r.section ?? null,
      })));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="View and manage the student roster for this class."
        why="Assigning students to classes by (department, year, section) lets timetables and attendance target the right cohort."
        contextLabel="Class Roster"
        statusTone="info"
        statusSummary={`${students.length} students in this class.`}
        primaryAction={{ label: "Classes", href: "/admin/classes" }}
        secondaryActions={[{ label: "Timetable", href: `/admin/classes/${classId}/timetable` }]}
      />
      <WidgetBoundary name="ClassLive" title="What's happening in this class" resetKey={pollLive?.lastPollAt}>
        <div className="p-4 min-w-0 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="surface-card p-3 rounded-lg">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                <Vote className="w-3.5 h-3.5 text-action-info" /> Polls
              </div>
              <p className="mt-1 text-lg font-semibold text-text-primary tabular-nums">
                {pollLive ? `${pollLive.open} open · ${pollLive.closed} closed` : "—"}
              </p>
              {pollLive?.lastPollAt && (
                <p className="text-[10px] text-text-muted">last {new Date(pollLive.lastPollAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</p>
              )}
            </div>
            <div className="surface-card p-3 rounded-lg">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                <Users className="w-3.5 h-3.5 text-action-success" /> Ballots cast
              </div>
              <p className="mt-1 text-lg font-semibold text-text-primary tabular-nums">{pollLive?.votes ?? "—"}</p>
            </div>
            <div className="surface-card p-3 rounded-lg">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                <Inbox className="w-3.5 h-3.5 text-action-warning" /> Open requests
              </div>
              <p className="mt-1 text-lg font-semibold text-text-primary tabular-nums">{openReqs.length}</p>
            </div>
            <div className="surface-card p-3 rounded-lg">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                <Clock className="w-3.5 h-3.5 text-action-primary" /> Coordinator
              </div>
              <p className={`mt-1 text-sm font-semibold ${hasCR ? "text-action-success" : hasCR === false ? "text-action-warning" : "text-text-muted"}`}>
                {hasCR === null ? "…" : hasCR ? "Active CR" : "No CR appointed"}
              </p>
            </div>
          </div>
          {openReqs.length > 0 && (
            <ul className="surface-card p-3 rounded-lg space-y-1.5 max-h-40 overflow-y-auto">
              {openReqs.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-text-primary">{r.title}</span>
                  <span className="shrink-0 rounded bg-bg-elevated px-1.5 py-0.5 text-[10px] text-text-muted">
                    {r.category_code} · {r.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </WidgetBoundary>
      <WidgetBoundary name="ClassRoster" title="Student Roster">
        <div className="p-4 min-w-0 space-y-3">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading roster…
            </div>
          ) : students.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-text-muted">
              <Users className="w-8 h-8 opacity-40" />
              <p className="text-sm">No students assigned to this class yet.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={toggleAll}
                  className="flex items-center gap-1 text-text-muted hover:text-text-primary"
                >
                  {selected.size === students.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  {selected.size === students.length ? "Deselect all" : "Select all"}
                </button>
                <span className="text-text-muted">{selected.size} selected</span>
              </div>
              <DataTable
                data={students}
                keyExtractor={(r: any) => r.id}
                columns={[
                  { header: "", accessor: (r: any) => (
                    <button type="button" onClick={() => toggle(r.id)} className="text-text-muted">
                      {selected.has(r.id) ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </button>
                  )},
                  { header: "Name", accessor: (r: any) => r.name },
                  { header: "Roll", accessor: (r: any) => <span className="font-mono">{r.roll}</span> },
                  { header: "Year", accessor: (r: any) => r.year ?? "—" },
                  { header: "Section", accessor: (r: any) => r.section ?? "—" },
                ]}
              />
              {selected.size > 0 && (
                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <span className="text-xs text-text-muted">Bulk assign:</span>
                  <input
                    type="number"
                    placeholder="Year"
                    className="w-16 rounded border border-input bg-input px-2 py-1 text-xs"
                    value={bulkYear}
                    onChange={(e) => setBulkYear(e.target.value)}
                  />
                  <input
                    placeholder="Section"
                    className="w-16 rounded border border-input bg-input px-2 py-1 text-xs"
                    value={bulkSection}
                    onChange={(e) => setBulkSection(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={saving || (!bulkYear.trim() && !bulkSection.trim())}
                    onClick={handleBulkAssign}
                    className="rounded bg-action-primary px-3 py-1.5 text-xs text-white hover:bg-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? "Saving…" : `Assign ${selected.size} student(s)`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

function ClassRosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const classId = decodeURIComponent(id);
  return (
    <Suspense fallback={<PageLoading />}>
      <ClassRosterInner classId={classId} />
    </Suspense>
  );
}

export default ClassRosterPage;
