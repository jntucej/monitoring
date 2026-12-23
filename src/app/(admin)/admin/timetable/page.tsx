"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, CalendarDays, CheckCircle2, Loader2, RefreshCw, AlertTriangle, ShieldCheck, Plus, Grid3X3, List } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { Drawer } from "@/components/ui/drawer";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

interface TimetableEntry {
  id: string;
  day_of_week: string | number;
  start_period: number;
  span_periods?: number;
  section_id: string;
  allocation_id: string;
  room_code: string;
  status: string;
  template_id?: string;
  [key: string]: unknown;
}

interface LintDiag { code: string; severity: "error" | "warning" | string; message: string; }
interface Catalog {
  template: { id: string; status?: string; name?: string; workingDays?: string[]; slots?: Array<{ id?: string; startPeriod?: number; endPeriod?: number; startTime?: string; endTime?: string; label?: string }>; [key: string]: unknown } | null;
  allocations: Array<{ id: string; s_no?: number; subjectName?: string; shortForm?: string; courseCode?: string; facultyIds?: string[]; [key: string]: unknown }>;
  entries: TimetableEntry[];
  sections: Array<{ id: string; name?: string; [key: string]: unknown }>;
  lintDiagnostics: LintDiag[];
  canManage?: boolean;
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function AdminTimetablePage() {
  const [data, setData] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState("week");
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  // Create drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newSection, setNewSection] = useState("");
  const [newAllocation, setNewAllocation] = useState("");
  const [newDay, setNewDay] = useState("Mon");
  const [newStart, setNewStart] = useState(1);
  const [newSpan, setNewSpan] = useState(1);
  const [newRoom, setNewRoom] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/timetable/template", { headers: getAuthHeaders(), cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      setData(body.data as Catalog);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load timetable");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const template = data?.template;
  const entries = data?.entries ?? [];
  const sections = data?.sections ?? [];
  const allocations = data?.allocations ?? [];
  const diags = data?.lintDiagnostics ?? [];
  const errors = diags.filter((d) => d.severity === "error");
  const warnings = diags.filter((d) => d.severity !== "error");

  const alloc = (id: string) => allocations.find((a) => a.id === id);
  const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? id;

  // Build weekly grid: rows = slots (periods), cols = working days
  const workingDays: string[] = (template?.workingDays as string[] | undefined) ?? DAY_NAMES;
  const slots: Array<{ startPeriod?: number; label?: string; startTime?: string; endTime?: string }> =
    (template?.slots as Array<{ startPeriod?: number; label?: string; startTime?: string; endTime?: string }> | undefined) ?? [];
  const periodRows = slots.length > 0
    ? slots.map((s, i) => ({ period: s.startPeriod ?? i + 1, label: s.label ?? `P${s.startPeriod ?? i + 1}`, time: s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : "" }))
    : Array.from({ length: 8 }, (_, i) => ({ period: i + 1, label: `P${i + 1}`, time: "" }));

  const entryAt = (day: string, period: number) =>
    entries.find((e) => String(e.day_of_week) === day && e.start_period === period);

  const createEntry = useCallback(async () => {
    if (!template?.id || !newSection || !newAllocation || !newRoom) {
      setCreateError("Section, allocation and room are required.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/admin/timetable/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          templateId: template.id,
          sectionId: newSection,
          dayOfWeek: newDay,
          startPeriod: newStart,
          spanPeriods: newSpan,
          allocationId: newAllocation,
          roomCode: newRoom,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.success === false) {
        const msg = body?.error?.message ?? `HTTP ${res.status}`;
        const diags = body?.error?.diagnostics as LintDiag[] | undefined;
        throw new Error(diags ? `${msg} — ${diags.map((d) => d.message).join("; ")}` : msg);
      }
      setDrawerOpen(false);
      setToast({ kind: "ok", msg: "Period created." });
      await load();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }, [template?.id, newSection, newAllocation, newDay, newStart, newSpan, newRoom, load]);

  const publish = useCallback(async () => {
    if (!template?.id) return;
    setPublishing(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/timetable/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ templateId: template.id }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.success === false) {
        const msg = body?.error?.message ?? `HTTP ${res.status}`;
        const diags = body?.error?.diagnostics as LintDiag[] | undefined;
        throw new Error(diags ? `${msg} — ${diags.map((d) => d.message).join("; ")}` : msg);
      }
      setToast({ kind: "ok", msg: "Timetable published." });
      await load();
    } catch (e) {
      setToast({ kind: "err", msg: e instanceof Error ? e.message : "Publish failed" });
    } finally {
      setPublishing(false);
    }
  }, [template?.id, load]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/admin/attendance" className="text-text-muted hover:text-text-primary">
            <CalendarDays className="h-4 w-4 rotate-180" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Timetable manager</h1>
            <p className="text-xs text-text-muted">Academic schedule · {template?.status ?? "—"} · {entries.length} entries</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {data?.canManage && (
            <Button size="sm" onClick={() => setDrawerOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Create period
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
          {data?.canManage && template && (
            <Button size="sm" onClick={() => void publish()} disabled={publishing || errors.length > 0}>
              {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              Publish
            </Button>
          )}
        </div>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">{error}</div>
      )}

      <Tabs value={view} onValueChange={setView}>
        <Tabs.List>
          <Tabs.Tab value="week"><Grid3X3 className="h-3.5 w-3.5 mr-1" />Week</Tabs.Tab>
          <Tabs.Tab value="list"><List className="h-3.5 w-3.5 mr-1" />List</Tabs.Tab>
          <Tabs.Tab value="diags"><AlertTriangle className="h-3.5 w-3.5 mr-1" />Diagnostics ({diags.length})</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="week">
          {loading && !data ? (
            <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
          ) : (
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <div className="min-w-[720px]">
                  {/* Header row */}
                  <div className="grid" style={{ gridTemplateColumns: `90px repeat(${workingDays.length}, 1fr)` }}>
                    <div className="border-b border-border p-2 text-[10px] font-semibold text-text-muted uppercase">Time</div>
                    {workingDays.map((d) => (
                      <div key={d} className="border-b border-l border-border p-2 text-[10px] font-semibold text-text-primary uppercase text-center">{d}</div>
                    ))}
                  </div>
                  {/* Period rows */}
                  {periodRows.map((row) => (
                    <div key={row.period} className="grid" style={{ gridTemplateColumns: `90px repeat(${workingDays.length}, 1fr)` }}>
                      <div className="border-b border-border p-2 text-[10px] text-text-muted">
                        <p className="font-semibold">{row.label}</p>
                        {row.time && <p className="text-[9px]">{row.time}</p>}
                      </div>
                      {workingDays.map((day) => {
                        const e = entryAt(day, row.period);
                        const a = e ? alloc(e.allocation_id) : null;
                        return (
                          <div key={day} className="border-b border-l border-border p-1 min-h-[60px]">
                            {e ? (
                              <div className={`rounded-lg border px-2 py-1.5 text-[10px] ${e.status === "PUBLISHED" ? "border-action-success/30 bg-action-success/5" : "border-border bg-bg-elevated"}`}>
                                <p className="font-semibold text-text-primary truncate">{a?.shortForm ?? a?.subjectName ?? e.allocation_id}</p>
                                <p className="text-text-muted truncate">{sectionName(e.section_id)}</p>
                                <p className="text-text-muted truncate">{e.room_code}</p>
                                <Badge className={`text-[9px] mt-0.5 ${e.status === "PUBLISHED" ? "bg-action-success/10 text-action-success" : "bg-bg-base text-text-muted"}`}>{e.status}</Badge>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => { setNewDay(day); setNewStart(row.period); setDrawerOpen(true); }}
                                className="w-full h-full min-h-[52px] rounded-lg border border-dashed border-border/60 text-text-muted hover:border-action-primary/40 hover:text-action-primary text-[10px] flex items-center justify-center"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="list">
          <Card>
            <CardContent className="p-0">
              {entries.length === 0 ? (
                <p className="text-xs text-text-muted py-8 text-center">No entries.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-text-muted border-b border-border">
                        <th className="py-2 pr-3 font-medium">Day</th>
                        <th className="py-2 pr-3 font-medium">Period</th>
                        <th className="py-2 pr-3 font-medium">Section</th>
                        <th className="py-2 pr-3 font-medium">Subject</th>
                        <th className="py-2 pr-3 font-medium">Room</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((e) => {
                        const a = alloc(e.allocation_id);
                        return (
                          <tr key={e.id} className="border-b border-border/50 hover:bg-bg-base/40">
                            <td className="py-2 pr-3 text-text-secondary">{e.day_of_week}</td>
                            <td className="py-2 pr-3 tabular-nums text-text-secondary">{e.start_period}{e.span_periods && e.span_periods > 1 ? `–${e.start_period + e.span_periods - 1}` : ""}</td>
                            <td className="py-2 pr-3 text-text-muted">{sectionName(e.section_id)}</td>
                            <td className="py-2 pr-3 text-text-muted">{a?.shortForm ?? a?.subjectName ?? e.allocation_id}</td>
                            <td className="py-2 pr-3 text-text-muted">{e.room_code}</td>
                            <td className="py-2"><Badge className={`text-[10px] ${e.status === "PUBLISHED" ? "bg-action-success/10 text-action-success" : "bg-bg-elevated text-text-muted"}`}>{e.status}</Badge></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel value="diags">
          {diags.length === 0 ? (
            <Card><CardContent className="p-8 text-center"><p className="text-xs text-text-muted">No diagnostics.</p></CardContent></Card>
          ) : (
            <Card>
              <CardContent className="p-4">
                <ul className="space-y-1.5">
                  {diags.map((d, i) => (
                    <li key={i} className={`text-xs rounded-lg border px-3 py-2 ${d.severity === "error" ? "border-action-danger/30 bg-action-danger/5 text-action-danger" : "border-action-warning/30 bg-action-warning/5 text-action-warning"}`}>
                      <span className="font-semibold uppercase text-[10px] mr-2">{d.severity}</span>
                      <span className="font-mono text-[10px] mr-2">[{d.code}]</span>
                      {d.message}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </Tabs.Panel>
      </Tabs>

      {/* Create period drawer */}
      <Drawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title="Create timetable period" placement="right">
        <div className="space-y-3 text-xs">
          {createError && (
            <div className="rounded-lg border border-action-danger/30 bg-action-danger/5 p-2 text-action-danger">{createError}</div>
          )}
          <div>
            <label className="text-[10px] text-text-muted uppercase tracking-wide block mb-1">Section</label>
            <select value={newSection} onChange={(e) => setNewSection(e.target.value)} className="w-full bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary">
              <option value="">Select section…</option>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name ?? s.id}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-text-muted uppercase tracking-wide block mb-1">Allocation (subject)</label>
            <select value={newAllocation} onChange={(e) => setNewAllocation(e.target.value)} className="w-full bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary">
              <option value="">Select allocation…</option>
              {allocations.map((a) => <option key={a.id} value={a.id}>{a.shortForm ?? a.subjectName ?? a.id}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-text-muted uppercase tracking-wide block mb-1">Day</label>
            <select value={newDay} onChange={(e) => setNewDay(e.target.value)} className="w-full bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary">
              {workingDays.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-text-muted uppercase tracking-wide block mb-1">Start period</label>
              <input type="number" value={newStart} onChange={(e) => setNewStart(Number(e.target.value))} min={1} className="w-full bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary" />
            </div>
            <div>
              <label className="text-[10px] text-text-muted uppercase tracking-wide block mb-1">Span periods</label>
              <input type="number" value={newSpan} onChange={(e) => setNewSpan(Number(e.target.value))} min={1} className="w-full bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary" />
            </div>
          </div>
          <div>
            <label className="text-[10px] text-text-muted uppercase tracking-wide block mb-1">Room code</label>
            <input type="text" value={newRoom} onChange={(e) => setNewRoom(e.target.value)} placeholder="Room 204" className="w-full bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary" />
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Button size="sm" onClick={() => void createEntry()} disabled={creating}>
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Save period
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
          </div>
        </div>
      </Drawer>

      {toast && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${toast.kind === "ok" ? "border-action-success/30 bg-action-success/5 text-action-success" : "border-action-danger/30 bg-action-danger/5 text-action-danger"}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
