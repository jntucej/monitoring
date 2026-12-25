"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus, Trash2, Loader2, CalendarDays, Upload, AlertCircle,
  ChevronLeft, ChevronRight, X,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { AnalyticsChartCard } from "@/components/admin/shared/analytics/AnalyticsChartCard";
import { getAuthHeaders } from "@/lib/utils";

interface Holiday {
  id: string;
  target_type: string; // campus | gate | class
  target_id: string;
  exception_date: string; // YYYY-MM-DD
  override_mode: string;
  reason: string;
  created_at?: string;
}

interface Gate {
  id: string;
  locationCode?: string;
  location_code?: string;
  name: string;
}

const SCOPES = [
  { value: "campus", label: "Whole Campus" },
  { value: "gate", label: "Specific Gate" },
  { value: "class", label: "Specific Class" },
];

// Tailwind classes per scope — campus=indigo, gate=amber, class=emerald.
const SCOPE_STYLE: Record<string, { chip: string; dot: string; label: string }> = {
  campus: { chip: "bg-indigo-500/15 text-indigo-300 border-indigo-500/40", dot: "bg-indigo-400", label: "Campus" },
  gate: { chip: "bg-amber-500/15 text-amber-300 border-amber-500/40", dot: "bg-amber-400", label: "Gate" },
  class: { chip: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40", dot: "bg-emerald-400", label: "Class" },
};

const DOW_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AdminHolidaysPage() {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calendar cursor (first day of the visible month).
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  // Inline "add holiday" editor state.
  const [editorDate, setEditorDate] = useState<string | null>(null); // YYYY-MM-DD being edited
  const [scope, setScope] = useState("campus");
  const [targetId, setTargetId] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const [csvText, setCsvText] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [bulkResult, setBulkResult] = useState<unknown>(null);
  const [committing, setCommitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, gRes] = await Promise.all([
        fetch("/api/admin/holidays", { headers: getAuthHeaders(), cache: "no-store" }),
        fetch("/api/gates", { cache: "no-store" }).catch(() => null),
      ]);
      const hJson = await hRes.json();
      if (hJson?.success) setHolidays(hJson.data?.holidays ?? []);
      else setError(hJson?.error?.message || "Failed to load holidays");
      if (gRes?.ok) {
        const gJson = await gRes.json().catch(() => null);
        const list = gJson?.data ?? gJson;
        if (Array.isArray(list)) setGates(list);
      }
    } catch {
      setError("Network error loading holidays");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openEditor = (dateStr: string) => {
    setEditorDate(dateStr);
    setScope("campus");
    setTargetId("");
    setName("");
    setError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorDate || !name || (scope !== "campus" && !targetId)) {
      setError("Name" + (scope !== "campus" ? " and target" : "") + " are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          target_type: scope,
          target_id: scope === "campus" ? "all" : targetId,
          exception_date: editorDate,
          reason: name,
        }),
      });
      const json = await res.json();
      if (json?.success) {
        setEditorDate(null); setName(""); setTargetId("");
        await load();
      } else {
        setError(json?.error?.message || "Failed to create holiday");
      }
    } catch {
      setError("Network error creating holiday");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/holidays?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (json?.success) await load();
      else setError(json?.error?.message || "Failed to delete holiday");
    } catch {
      setError("Network error deleting holiday");
    }
  };

  const handleBulkCommit = async () => {
    if (!csvText.trim()) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/holidays/bulk/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ csv: csvText, skipErrors: true }),
      });
      const json = await res.json();
      setBulkResult(json?.data ?? json);
      if (json?.success) { setCsvText(""); await load(); }
    } catch {
      setError("Network error committing holidays");
    } finally {
      setCommitting(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text().then((t) => setCsvText(t));
  };

  // ── Derived views ──
  const sorted = useMemo(
    () => [...holidays].sort((a, b) => a.exception_date.localeCompare(b.exception_date)),
    [holidays],
  );

  // Holidays grouped by date for quick lookup on the grid.
  const byDate = useMemo(() => {
    const map = new Map<string, Holiday[]>();
    for (const h of holidays) {
      const list = map.get(h.exception_date) ?? [];
      list.push(h);
      map.set(h.exception_date, list);
    }
    return map;
  }, [holidays]);

  const byMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of sorted) {
      const key = h.exception_date.slice(0, 7);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()].map(([month, count]) => ({ month, count }));
  }, [sorted]);

  const campusCount = holidays.filter((h) => h.target_type === "campus").length;
  const gateCount = holidays.filter((h) => h.target_type === "gate").length;
  const classCount = holidays.filter((h) => h.target_type === "class").length;
  const scopeChartData = [
    { scope: "Campus", count: campusCount },
    { scope: "Gate", count: gateCount },
    { scope: "Class", count: classCount },
  ];

  // Upcoming holidays (today onward).
  const todayStr = ymd(today);
  const upcoming = sorted.filter((h) => h.exception_date >= todayStr).slice(0, 6);

  const targetLabel = (h: Holiday) => {
    if (h.target_type === "campus") return "Whole Campus";
    if (h.target_type === "gate") {
      const g = gates.find((x) => x.id === h.target_id);
      return g ? g.name || g.locationCode || g.location_code || h.target_id : h.target_id;
    }
    return h.target_id;
  };

  // ── Calendar grid math ──
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDow = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ date: string; day: number; inMonth: boolean }> = [];
  // Leading days from previous month.
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = new Date(year, month, -i);
    cells.push({ date: ymd(d), day: d.getDate(), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: ymd(new Date(year, month, day)), day, inMonth: true });
  }
  // Trailing days to fill the last week.
  while (cells.length % 7 !== 0) {
    const idx = cells.length;
    const d = new Date(year, month, idx - firstDow + 1);
    cells.push({ date: ymd(d), day: d.getDate(), inMonth: false });
  }

  const monthHolidayCount = holidays.filter((h) => h.exception_date.slice(0, 7) === `${year}-${String(month + 1).padStart(2, "0")}`).length;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Declare holidays for the whole campus, a specific gate, or a class."
        why="A holiday closes the gate and skips timetable/attendance for that date so no one is marked absent."
        contextLabel="Holiday Calendar"
        statusSummary={`${holidays.length} holiday${holidays.length === 1 ? "" : "s"} configured · ${monthHolidayCount} this month.`}
        primaryAction={{ label: "Gate Schedule", href: "/admin/gates/schedule" }}
        secondaryAction={{ label: "Academics", href: "/admin/academic" }}
      />

      {error && (
        <div className="surface-card p-4 bg-rose-500/10 text-rose-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Calendar ── */}
      <div className="surface-card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-semibold">{MONTHS[month]} {year}</h2>
            {monthHolidayCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/40">
                {monthHolidayCount} holiday{monthHolidayCount === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCursor(new Date(year, month, 1))}
              className="px-2.5 py-1 text-xs rounded border border-border hover:bg-bg-elevated"
            >
              Today
            </button>
            <button
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="p-1.5 rounded hover:bg-bg-elevated"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="p-1.5 rounded hover:bg-bg-elevated"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-3 mb-2 text-xs text-muted">
          {Object.entries(SCOPE_STYLE).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${v.dot}`} /> {v.label}
            </span>
          ))}
          <span className="ml-auto hidden sm:inline">Click any day to add a holiday</span>
        </div>

        {/* Weekday header */}
        <div className="grid grid-cols-7 gap-1 mb-1">
          {DOW_LABELS.map((d) => (
            <div key={d} className="text-center text-[11px] font-medium text-muted py-1">{d}</div>
          ))}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((c) => {
            const dayHolidays = byDate.get(c.date) ?? [];
            const isToday = c.date === todayStr;
            return (
              <button
                key={c.date}
                onClick={() => openEditor(c.date)}
                className={[
                  "min-h-[74px] rounded-lg border p-1.5 text-left flex flex-col gap-1 transition",
                  c.inMonth ? "bg-bg-elevated/40 border-border/60 hover:border-indigo-500/60" : "bg-transparent border-transparent opacity-40 hover:opacity-70",
                  isToday ? "ring-2 ring-indigo-500" : "",
                ].join(" ")}
              >
                <span className={[
                  "text-xs w-6 h-6 inline-flex items-center justify-center rounded-full",
                  isToday ? "bg-indigo-500 text-white font-semibold" : "text-text-primary",
                ].join(" ")}>
                  {c.day}
                </span>
                <span className="flex flex-col gap-0.5 w-full">
                  {dayHolidays.slice(0, 2).map((h) => (
                    <span
                      key={h.id}
                      className={`text-[10px] leading-tight px-1 py-0.5 rounded border truncate ${SCOPE_STYLE[h.target_type]?.chip ?? "bg-bg-elevated text-text-muted border-border"}`}
                      title={`${h.reason} (${targetLabel(h)})`}
                    >
                      {h.reason}
                    </span>
                  ))}
                  {dayHolidays.length > 2 && (
                    <span className="text-[10px] text-muted">+{dayHolidays.length - 2} more</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Inline editor (modal-style card) ── */}
      {editorDate && (
        <div className="surface-card p-4 sm:p-5 border-indigo-500/40">
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add holiday on {editorDate}
              </h3>
              <button type="button" onClick={() => setEditorDate(null)} className="text-muted hover:text-text-primary">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-xs space-y-1">
                <span className="text-muted">Scope</span>
                <select
                  value={scope}
                  onChange={(e) => { setScope(e.target.value); setTargetId(""); }}
                  className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm"
                >
                  {SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
              {scope !== "campus" && (
                <label className="text-xs space-y-1">
                  <span className="text-muted">{scope === "gate" ? "Gate" : "Class ID"}</span>
                  {scope === "gate" ? (
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm"
                    >
                      <option value="">Select gate…</option>
                      {gates.map((g) => (
                        <option key={g.id} value={g.id}>{g.name || g.locationCode || g.location_code || g.id}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      placeholder="e.g. CSE-A"
                      className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm"
                    />
                  )}
                </label>
              )}
              <label className="text-xs space-y-1">
                <span className="text-muted">Holiday Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Diwali"
                  className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm"
                />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-500 text-white text-sm disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Add Holiday
              </button>
              <button type="button" onClick={() => setEditorDate(null)} className="px-3 py-1.5 text-sm text-muted hover:text-text-primary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Upcoming + bulk import ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-4 sm:p-5">
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-3">
            <CalendarDays className="w-4 h-4" /> Upcoming Holidays
          </h2>
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="size-6 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : upcoming.length === 0 ? (
            <p className="text-sm text-muted py-4 text-center">No upcoming holidays. Click a day above to add one.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((h) => (
                <li key={h.id} className="flex items-center gap-3 text-sm">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${SCOPE_STYLE[h.target_type]?.dot ?? "bg-text-muted"}`} />
                  <span className="font-mono text-xs text-muted w-24 shrink-0">{h.exception_date}</span>
                  <span className="truncate">{h.reason}</span>
                  <span className="text-xs text-muted ml-auto shrink-0">{targetLabel(h)}</span>
                  <button onClick={() => handleDelete(h.id)} className="text-rose-400 hover:text-rose-300 shrink-0" aria-label="Delete holiday">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="surface-card p-4 sm:p-5">
          <button
            onClick={() => setShowBulk((v) => !v)}
            className="w-full flex items-center justify-between text-sm font-semibold"
          >
            <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Bulk Import (CSV)</span>
            <ChevronRight className={`w-4 h-4 transition ${showBulk ? "rotate-90" : ""}`} />
          </button>
          {showBulk && (
            <div className="space-y-2 pt-3">
              <p className="text-xs text-muted">
                Columns: <code>date,name,scope,target</code> — scope = campus|gate|class, target = gate/class id (blank for campus).
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border bg-bg-elevated text-xs hover:bg-bg-surface"
                >
                  <Upload className="w-3.5 h-3.5" /> Choose CSV
                </button>
                {csvText.trim() && (
                  <span className="text-xs text-muted">{csvText.trim().split("\n").filter(Boolean).length} line(s)</span>
                )}
              </div>
              <input type="file" accept=".csv,text/csv" ref={fileInputRef} className="hidden" onChange={handleFile} />
              <textarea
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                rows={5}
                placeholder={"date,name,scope,target\n2026-12-25,Christmas,campus,\n2026-11-14,Founders Day,gate,GATE-01"}
                className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-xs font-mono"
              />
              <button
                onClick={handleBulkCommit}
                disabled={committing || !csvText.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-white text-sm disabled:opacity-50"
              >
                {committing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Commit
              </button>
              {bulkResult != null && (
                <pre className="text-xs bg-bg-elevated p-2 rounded overflow-auto max-h-40">{JSON.stringify(bulkResult, null, 2)}</pre>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Infographics ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AnalyticsChartCard
          label="Holidays by Scope"
          value={holidays.length}
          hint="Total configured holidays"
          href="/admin/holidays"
          data={scopeChartData}
          xKey="scope"
          series={[{ key: "count", label: "Holidays", color: "var(--chart-1, #6366f1)" }]}
          allowedTypes={["bar", "pie", "radial"]}
        />
        <AnalyticsChartCard
          label="Holidays by Month"
          value={byMonth.length}
          hint="Months with at least one holiday"
          href="/admin/holidays"
          data={byMonth.length ? byMonth : [{ month: "—", count: 0 }]}
          xKey="month"
          series={[{ key: "count", label: "Holidays", color: "var(--chart-2, #22c55e)" }]}
          allowedTypes={["bar", "line", "area"]}
        />
      </div>
    </div>
  );
}