"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus, Upload, Download, Pencil, Ban, CheckCircle2, Globe, GlobeOff, Archive, AlertTriangle,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, type SelectOption } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import { csvRow } from "@/lib/csv";
import { parseCsv } from "@/lib/user-import";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

/**
 * /admin/events — institutional campus calendar + event operations.
 *
 * Real backend (all admin-gated, real rows — no fake data):
 *   GET  /api/admin/events           — list (all, incl. unpublished)
 *   POST /api/admin/events           — create
 *   GET  /api/admin/events/[id]      — detail + registration count
 *   PATCH/DELETE /api/admin/events/[id] — edit / publish / cancel / archive
 *   POST /api/admin/events/import    — two-phase CSV import (preview -> commit)
 *   GET  /api/admin/events/ics       — ICS (text/calendar) export
 *
 * The calendar is a hand-rolled month/week/agenda grid (no calendar library
 * is installed in this stack). Every action is permission-checked server-side;
 * the UI reflects the real result state (e.g. a duplicate is rejected, a
 * commit reports how many rows imported vs failed).
 */

interface EventRow {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  capacity: number | null;
  is_public: boolean;
  is_published: boolean;
}

const CATEGORIES: SelectOption[] = [
  { value: "general", label: "General" },
  { value: "examination", label: "Examination" },
  { value: "internal_assessment", label: "Internal assessment" },
  { value: "cultural", label: "Cultural" },
  { value: "technical", label: "Technical" },
  { value: "sports", label: "Sports" },
  { value: "workshop", label: "Workshop" },
  { value: "seminar", label: "Seminar" },
  { value: "meeting", label: "Meeting" },
  { value: "department", label: "Department" },
  { value: "hostel", label: "Hostel" },
  { value: "administrative", label: "Administrative" },
  { value: "class", label: "Class" },
];

const CATEGORY_COLORS: Record<string, string> = {
  examination: "text-violet-500",
  cultural: "text-pink-500",
  technical: "text-sky-500",
  sports: "text-emerald-500",
  workshop: "text-amber-500",
  seminar: "text-cyan-500",
};

function AdminEventsInner() {
  const { addToast } = useToast();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"month" | "week" | "agenda">("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [categoryFilter, setCategoryFilter] = useState("");
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/events?limit=200", { headers: getAuthHeaders(), cache: "no-store" });
      const body = await res.json();
      if (body?.success && Array.isArray(body.data?.items)) setEvents(body.data.items as EventRow[]);
      else {
        addToast({ variant: "error", title: "Events unavailable", message: body?.error?.message ?? "Failed to load events" });
      }
    } catch (e) {
      addToast({ variant: "error", title: "Events unavailable", message: e instanceof Error ? e.message : "Network error" });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(
    () => events.filter((e) => !categoryFilter || e.category === categoryFilter),
    [events, categoryFilter],
  );

  const mutate = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/events/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(patch),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) {
      addToast({ variant: "error", title: "Update failed", message: body?.error?.message ?? `HTTP ${res.status}` });
      return false;
    }
    await load();
    return true;
  };

  const handleAction = async (e: EventRow, action: "publish" | "unpublish" | "cancel" | "archive") => {
    setBusy(true);
    let okResult = false;
    if (action === "publish" || action === "unpublish") {
      okResult = await mutate(e.id, { is_published: action === "publish" });
      if (okResult) addToast({ variant: "success", title: action === "publish" ? "Event published" : "Event unpublished", message: "Visibility updated." });
    } else if (action === "cancel") {
      okResult = await mutate(e.id, { is_published: false, ends_at: new Date().toISOString() });
      if (okResult) addToast({ variant: "success", title: "Event cancelled", message: "Marked unpublished with a past end time." });
    } else if (action === "archive") {
      // Archive = soft delete: unpublish but preserve the record + registrations.
      // (The server endpoint also supports an explicit hard delete, gated to
      // 0 registrations — kept out of this list so the destructive path is
      // never one click away from a routine action.)
      const res = await fetch(`/api/admin/events/${e.id}`, { method: "DELETE", headers: getAuthHeaders() });
      const body = await res.json().catch(() => null);
      okResult = res.ok && body?.success;
      if (okResult) addToast({ variant: "success", title: "Event archived", message: `Registration history preserved (${body?.data?.registrations ?? "?"} registrations).` });
      else addToast({ variant: "error", title: "Archive failed", message: body?.error?.message ?? `HTTP ${res.status}` });
    }
    setBusy(false);
  };

  const exportCsv = () => {
    const lines = [csvRow(["id", "title", "category", "description", "location", "starts_at", "ends_at", "capacity", "is_published"])];
    for (const e of visible) {
      lines.push(csvRow([
        e.id, e.title, e.category ?? "", e.description ?? "", e.location ?? "",
        e.starts_at, e.ends_at ?? "", String(e.capacity ?? ""), e.is_published ? "true" : "false",
      ]));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `campus-events-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportIcs = async () => {
    const res = await fetch(`/api/admin/events/ics?include=all`, { headers: getAuthHeaders() });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success || !body.data?.ics) {
      addToast({ variant: "error", title: "ICS export failed", message: body?.error?.message ?? `HTTP ${res.status}` });
      return;
    }
    const blob = new Blob([body.data.ics], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `campus-events-${new Date().toISOString().slice(0, 10)}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (loading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <PageHeader title="Campus Calendar" subtitle="Loading events…" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="Campus Calendar"
        subtitle="Institutional events, schedules, and holiday operations"
        onRefresh={load}
      />
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Plan, publish, and import the institution's event calendar"
        contextLabel="Campus Calendar"
        statusTone={events.filter((e) => e.is_published && new Date(e.starts_at) > new Date()).length > 0 ? "ok" : "warn"}
        statusPill={`${events.length} events`}
        statusSummary={`${events.filter((e) => e.is_published).length} published · ${events.filter((e) => new Date(e.starts_at) > new Date()).length} upcoming`}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={view} onValueChange={(v) => setView(v as "month" | "week" | "agenda")}>
            <Tabs.List>
              <Tabs.Tab value="month">Month</Tabs.Tab>
              <Tabs.Tab value="week">Week</Tabs.Tab>
              <Tabs.Tab value="agenda">Agenda</Tabs.Tab>
            </Tabs.List>
          </Tabs>
          {view !== "agenda" && (
            <>
              <Button variant="ghost" size="sm" onClick={() => shiftMonth(cursor, -1)}>‹</Button>
              <span className="text-sm font-semibold text-text-primary min-w-40 text-center">
                {cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
              </span>
              <Button variant="ghost" size="sm" onClick={() => shiftMonth(cursor, 1)}>›</Button>
              <Button variant="ghost" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
            </>
          )}
          <Select
            options={[{ value: "", label: "All categories" }, ...CATEGORIES]}
            value={categoryFilter}
            onChange={setCategoryFilter}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="size-3.5" /> Import CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={exportIcs}>
            <Download className="size-3.5" /> ICS
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" /> New event
          </Button>
        </div>
      </div>

      {view === "month" && <MonthGrid cursor={cursor} events={visible} onEventClick={(e) => setEditing(e)} onCreateAt={() => setCreating(true)} />}
      {view === "week" && <WeekView cursor={cursor} events={visible} onEventClick={setEditing} />}
      {view === "agenda" && (
        <AgendaList events={visible} onEventClick={setEditing} onAction={handleAction} busy={busy} />
      )}

      {(creating || editing) && (
        <EventFormModal
          existing={editing}
          prefillDate={creating && !editing ? cursor : null}
          onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => { setCreating(false); setEditing(null); void load(); }}
        />
      )}

      <ImportWizard open={importOpen} onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); void load(); }} />

      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/holidays", label: "Holidays" },
        { href: "/admin/attendance", label: "Attendance" },
        { href: "/admin/analytics", label: "Analytics" },
      ]} />
    </div>
  );
}

function shiftMonth(d: Date, dir: number) {
  return new Date(d.getFullYear(), d.getMonth() + dir, 1);
}

/* ── Calendar views ──────────────────────────────────────────────── */

function eventsOn(e: EventRow, day: Date): boolean {
  const s = new Date(e.starts_at);
  const en = e.ends_at ? new Date(e.ends_at) : s;
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  return s < dayEnd && en >= dayStart;
}

function MonthGrid({ cursor, events, onEventClick, onCreateAt }: {
  cursor: Date; events: EventRow[]; onEventClick: (e: EventRow) => void; onCreateAt: () => void;
}) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startPad = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const today = new Date();
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
        <div key={d} className="text-center text-[10px] font-bold uppercase tracking-wider text-text-muted py-1">{d}</div>
      ))}
      {cells.map((day, i) => {
        if (!day) return <div key={i} />;
        const dayEvents = events.filter((e) => eventsOn(e, day));
        const isToday = day.toDateString() === today.toDateString();
        return (
          <div
            key={i}
            className={`min-h-20 rounded-lg border p-1.5 text-xs space-y-0.5 transition-colors ${
              isToday ? "border-action-primary/50 bg-action-primary/5" : "border-border bg-bg-surface"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`font-semibold ${isToday ? "text-action-primary" : "text-text-secondary"}`}>{day.getDate()}</span>
              <button
                type="button"
                onClick={onCreateAt}
                className="text-text-muted hover:text-action-primary text-base leading-none px-1"
                aria-label={`Add event on ${day.toLocaleDateString()}`}
              >+</button>
            </div>
            {dayEvents.slice(0, 3).map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onEventClick(e)}
                className={`block w-full truncate text-left rounded px-1 py-0.5 bg-bg-elevated/70 hover:bg-bg-elevated text-[10px] ${CATEGORY_COLORS[e.category ?? ""]} ${!e.is_published ? "opacity-50 line-through" : ""}`}
                title={`${e.title}${e.location ? ` · ${e.location}` : ""}`}
              >
                {e.title}
              </button>
            ))}
            {dayEvents.length > 3 && <p className="text-[10px] text-text-muted px-1">+{dayEvents.length - 3} more</p>}
          </div>
        );
      })}
    </div>
  );
}

function WeekView({ cursor, events, onEventClick }: { cursor: Date; events: EventRow[]; onEventClick: (e: EventRow) => void }) {
  const start = new Date(cursor);
  start.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7)); // Monday
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  return (
    <div className="grid grid-cols-1 md:grid-cols-7 gap-1.5">
      {days.map((day, i) => {
        const dayEvents = events.filter((e) => eventsOn(e, day));
        const isSunday = day.getDay() === 0;
        const isToday = day.toDateString() === new Date().toDateString();
        return (
          <div key={i} className={`rounded-lg border p-2 min-h-28 ${isToday ? "border-action-primary/50 bg-action-primary/5" : isSunday ? "border-amber-500/30 bg-amber-500/5" : "border-border bg-bg-surface"}`}>
            <p className="text-[10px] font-bold uppercase tracking-wide text-text-muted mb-1.5">
              {day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
              {isSunday && <span className="ml-1 text-amber-500/80" title="Institutional default: Sunday is a holiday unless overridden via /admin/holidays">· Sun</span>}
            </p>
            <div className="space-y-1">
              {dayEvents.length === 0 && <p className="text-[10px] text-text-muted/60">No events</p>}
              {dayEvents.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onEventClick(e)}
                  className={`block w-full text-left rounded px-1.5 py-1 bg-bg-elevated/70 hover:bg-bg-elevated text-[11px] ${CATEGORY_COLORS[e.category ?? ""]} ${!e.is_published ? "opacity-50 line-through" : ""}`}
                >
                  <span className="font-semibold">{e.title}</span>
                  <span className="block text-[10px] text-text-muted">{new Date(e.starts_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AgendaList({ events, onEventClick, onAction, busy }: {
  events: EventRow[]; onEventClick: (e: EventRow) => void;
  onAction: (e: EventRow, a: "publish" | "unpublish" | "cancel" | "archive") => void; busy: boolean;
}) {
  const sorted = [...events].sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  if (sorted.length === 0) return <EmptyState title="No events" description="Create an event or import a CSV to populate the calendar." />;
  return (
    <div className="divide-y divide-border rounded-xl border border-border bg-bg-surface overflow-hidden">
      {sorted.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center gap-3 p-3 hover:bg-bg-elevated/40 transition-colors">
          <button type="button" onClick={() => onEventClick(e)} className="flex-1 min-w-48 text-left">
            <p className={`text-sm font-semibold text-text-primary ${!e.is_published ? "line-through opacity-60" : ""}`}>{e.title}</p>
            <p className="text-xs text-text-muted">
              {new Date(e.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              {e.location ? ` · ${e.location}` : ""}
              {e.capacity ? ` · cap ${e.capacity}` : ""}
            </p>
          </button>
          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${e.is_published ? "bg-emerald-500/10 text-action-success" : "bg-bg-elevated text-text-muted"}`}>
            {e.is_published ? "Published" : "Draft/Archived"}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => onEventClick(e)} aria-label="Edit"><Pencil className="size-3.5" /></Button>
            {e.is_published ? (
              <Button variant="ghost" size="sm" onClick={() => onAction(e, "unpublish")} disabled={busy} aria-label="Unpublish"><GlobeOff className="size-3.5" /></Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => onAction(e, "publish")} disabled={busy} aria-label="Publish"><Globe className="size-3.5" /></Button>
            )}
            {e.is_published && (
              <Button variant="ghost" size="sm" onClick={() => onAction(e, "cancel")} disabled={busy} aria-label="Cancel"><Ban className="size-3.5" /></Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => onAction(e, "archive")} disabled={busy} aria-label="Archive"><Archive className="size-3.5" /></Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Create / edit modal ─────────────────────────────────────────── */

function EventFormModal({ existing, prefillDate, onClose, onSaved }: {
  existing: EventRow | null; prefillDate: Date | null; onClose: () => void; onSaved: () => void;
}) {
  const { addToast } = useToast();
  const [form, setForm] = useState({
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    category: existing?.category ?? "general",
    location: existing?.location ?? "",
    starts_at: toLocalInput(existing?.starts_at ?? prefillDate ? (existing?.starts_at ?? prefillDate?.toISOString()) : undefined),
    ends_at: toLocalInput(existing?.ends_at ?? undefined),
    capacity: existing?.capacity != null ? String(existing.capacity) : "",
    is_public: existing?.is_public ?? true,
    is_published: existing?.is_published ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!form.title.trim() || !form.starts_at) {
      setError("Title and start time are required.");
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category || null,
      location: form.location.trim() || null,
      starts_at: new Date(form.starts_at).toISOString(),
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      capacity: form.capacity ? Number(form.capacity) : null,
      is_public: form.is_public,
      is_published: form.is_published,
    };
    const res = existing
      ? await fetch(`/api/admin/events/${existing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          body: JSON.stringify(body),
        })
      : await fetch("/api/admin/events", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          body: JSON.stringify(body),
        });
    const json = await res.json().catch(() => null);
    setSaving(false);
    if (res.ok && json?.success) {
      addToast({ variant: "success", title: existing ? "Event updated" : "Event created", message: existing ? "Changes saved." : "The event is on the campus calendar." });
      onSaved();
    } else {
      setError(json?.error?.message ?? `Save failed (HTTP ${res.status})`);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={existing ? "Edit event" : "New event"} size="lg">
      <div className="space-y-3">
        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-2.5 text-xs text-action-danger">{error}</div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-text-muted block sm:col-span-2">
            Title *
            <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Convocation ceremony" />
          </label>
          <label className="text-xs text-text-muted block sm:col-span-2">
            Description
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={2}
              className="surface-card w-full mt-1 px-3 py-2 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
            />
          </label>
          <label className="text-xs text-text-muted block">
            Category
            <Select options={CATEGORIES} value={form.category} onChange={(v) => setForm((f) => ({ ...f, category: v }))} />
          </label>
          <label className="text-xs text-text-muted block">
            Venue / location
            <Input value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder="Main auditorium" />
          </label>
          <label className="text-xs text-text-muted block">
            Starts *
            <Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))} />
          </label>
          <label className="text-xs text-text-muted block">
            Ends
            <Input type="datetime-local" value={form.ends_at} onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))} />
          </label>
          <label className="text-xs text-text-muted block">
            Capacity
            <Input type="number" min={0} value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))} />
          </label>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-1.5 text-xs text-text-secondary">
              <input type="checkbox" checked={form.is_public} onChange={(e) => setForm((f) => ({ ...f, is_public: e.target.checked }))} className="accent-action-primary" /> Public
            </label>
            <label className="flex items-center gap-1.5 text-xs text-text-secondary">
              <input type="checkbox" checked={form.is_published} onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))} className="accent-action-primary" /> Published
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="primary" size="sm" onClick={save} disabled={saving}>
            {saving ? "Saving…" : existing ? "Save changes" : "Create event"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** datetime-local <-> ISO helpers */
function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ── CSV import wizard (preview -> commit, row-level reporting) ──── */

const IMPORT_TEMPLATE =
  "title,category,description,location,starts_at,ends_at,capacity\n" +
  "Tech Fest Opening,technical,Opening ceremony,Main Auditorium,2026-07-01T09:00,2026-07-01T11:00,500\n";

interface ImportVerdict { row: number; ok: boolean; duplicate?: boolean; reason?: string; }

function ImportWizard({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { addToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [preview, setPreview] = useState<Array<{ row: number; ok: boolean; duplicate?: boolean; reason?: string }> | null>(null);
  const [result, setResult] = useState<{ total: number; imported: number; failed: number; verdicts: ImportVerdict[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => { setFile(null); setRows([]); setPreview(null); setResult(null); };

  const parse = async (f: File) => {
    const text = await f.text();
    const parsed = await parseCsv(text);
    setFile(f);
    setRows(parsed);
    setPreview(null);
    setResult(null);
  };

  const toImportRows = () => rows.map((r) => ({
    title: r.title,
    category: r.category,
    description: r.description,
    location: r.location,
    starts_at: r.starts_at,
    ends_at: r.ends_at || null,
    capacity: r.capacity || null,
  }));

  const runPreview = async () => {
    setBusy(true);
    const res = await fetch("/api/admin/events/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ rows: toImportRows(), commit: false }),
    });
    const body = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok || !body?.success) {
      addToast({ variant: "error", title: "Preview failed", message: body?.error?.message ?? `HTTP ${res.status}` });
      return;
    }
    setPreview(body.data.verdicts ?? []);
  };

  const runCommit = async () => {
    setBusy(true);
    setResult(null);
    const res = await fetch("/api/admin/events/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ rows: toImportRows(), commit: true }),
    });
    const body = await res.json().catch(() => null);
    setBusy(false);
    if (res.ok && body?.success) {
      setResult({
        total: body.data.total,
        imported: body.data.imported,
        failed: body.data.failed,
        verdicts: body.data.verdicts ?? [],
      });
      addToast({ variant: "success", title: "Import complete", message: body.data.message });
      onDone();
    } else {
      addToast({ variant: "error", title: "Import rolled back", message: body?.error?.message ?? `HTTP ${res.status}` });
    }
  };

  const okCount = preview?.filter((v) => v.ok).length ?? 0;

  return (
    <Modal isOpen={open} onClose={onClose} title="Import events (CSV)" size="xl">
      <div className="space-y-4">
        <ol className="text-xs text-text-muted list-decimal list-inside space-y-1">
          <li>Download the template, fill rows, and upload the file.</li>
          <li>Preview validates every row (dates, required fields, duplicates) without writing.</li>
          <li>Confirm the commit — valid rows import in one transaction; rejected rows are reported row-by-row.</li>
        </ol>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => {
            const blob = new Blob([IMPORT_TEMPLATE], { type: "text/csv" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = "campus-events-template.csv";
            a.click();
            URL.revokeObjectURL(a.href);
          }}>
            <Download className="size-3.5" /> Template
          </Button>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void parse(f); }}
            className="text-xs text-text-muted file:surface-card file:mr-2 file:px-3 file:py-1.5 file:text-xs file:bg-bg-elevated"
          />
          {file && <span className="text-xs text-text-secondary">{file.name} · {rows.length} row(s)</span>}
        </div>

        {rows.length > 0 && !result && (
          <>
            {!preview ? (
              <Button variant="primary" size="sm" onClick={runPreview} disabled={busy}>
                {busy ? "Validating…" : "Validate & preview"}
              </Button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-text-secondary">
                  {okCount} of {preview.length} rows are importable.
                  {preview.some((v) => v.duplicate) && " Duplicates are rejected (same title + start time already exists)."}
                </p>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                  {preview.map((v) => (
                    <div key={v.row} className={`px-2.5 py-1.5 text-xs flex items-center gap-2 ${v.ok ? "text-text-secondary" : "text-action-danger"}`}>
                      {v.ok ? <CheckCircle2 className="size-3.5 text-action-success" /> : <AlertTriangle className="size-3.5" />}
                      <span className="font-mono text-text-muted">row {v.row}</span>
                      {!v.ok && <span>{v.duplicate ? "duplicate — " : ""}{v.reason}</span>}
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="primary" size="sm" onClick={runCommit} disabled={busy || okCount === 0}>
                    {busy ? "Importing…" : `Commit ${okCount} event(s)`}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={reset}>Start over</Button>
                </div>
              </div>
            )}
          </>
        )}

        {result && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-text-primary">
              Imported {result.imported} of {result.total} · {result.failed} rejected
            </p>
            {result.failed > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-text-danger/20">
                {result.verdicts.filter((v) => !v.ok).map((v) => (
                  <div key={v.row} className="px-2.5 py-1.5 text-xs text-action-danger">
                    row {v.row}: {v.duplicate ? "duplicate — " : ""}{v.reason}
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={onClose}>Done</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function AdminEventsPage() {
  return <AdminEventsInner />;
}
