"use client";

/**
 * Part 5 — Worker directory + individual worker profile (5.1/5.2/5.3).
 *
 * Directory: searchable, filterable, every row opens the tabbed profile.
 * Profile tabs: Overview / Current duty / Shift history / Working hours /
 * Handover history / Gate activity / Incidents / Audit — all server-derived
 * from GET /api/supervisor/workers/[id]. Scheduled vs actual hours are
 * kept distinct; overlaps are deduped on the server.
 */

import { useCallback, useMemo, useState } from "react";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { Search, Download, User, Clock, ArrowLeftRight, Radio, AlertTriangle, ScrollText } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { useUIStore } from "@/stores/uiStore";

interface DirectoryWorker {
  userId: string;
  name: string;
  role: string;
  uniqueId: string | null;
  gateId: string | null;
  locationName: string | null;
  status: string | null;
  firstIn: string | null;
  lastOut: string | null;
}

interface WorkerResponse {
  data: {
    workers: DirectoryWorker[];
  };
}

interface ProfileWorkingHours {
  daily: Array<{ date: string; seconds: number }>;
  weekly: { thisWeek: number; lastWeek: number };
  monthly: number;
  note: string;
}

interface ProfileResponse {
  data: {
    notFound?: boolean;
    worker: Record<string, unknown>;
    shiftHistory: Array<Record<string, unknown>>;
    workingHours: ProfileWorkingHours;
    handovers: Array<Record<string, unknown>>;
    gateActivity: Array<Record<string, unknown>>;
    incidents: Array<Record<string, unknown>>;
    audit: Array<Record<string, unknown>>;
  };
}

function fmtTime(v: unknown): string {
  if (!v) return "—";
  return new Date(String(v)).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDuration(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return "0h 00m";
  const h = Math.floor(totalSec / 3600);
  const m = Math.round((totalSec % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function Table({ headers, rows }: { headers: string[]; rows: Array<Record<string, unknown>> }) {
  if (rows.length === 0)
    return <p className="py-4 text-center text-xs text-text-muted">No records.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-border text-[10px] uppercase tracking-wide text-text-muted">
            {headers.map((h) => (
              <th key={h} className="px-2 py-1.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border/50">
              {headers.map((h) => (
                <td key={h} className="px-2 py-1.5 text-text-secondary">
                  {String(r[h] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TABS = [
  { key: "history", label: "Shift history" },
  { key: "hours", label: "Working hours" },
  { key: "handovers", label: "Handovers" },
  { key: "gate", label: "Gate activity" },
  { key: "incidents", label: "Incidents" },
  { key: "audit", label: "Audit" },
] as const;

export function WorkerProfile({ workerId, onBack }: { workerId: string; onBack: () => void }) {
  const { data, loading } = useApiResource<ProfileResponse>(
    `/api/supervisor/workers/${workerId}`,
    { ttlMs: 30_000 }
  );
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("history");

  if (loading) return <ListSkeleton rows={6} />;
  if (data?.data.notFound)
    return (
      <EmptyState
        title="Worker not found"
        description={`No worker record for ${workerId}.`}
        reason="restricted"
        action={
          <button
            type="button"
            onClick={onBack}
            className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white"
          >
            Back to directory
          </button>
        }
      />
    );

  const d = data!.data;
  const w = d.worker;
  const hours = d.workingHours;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-xs font-semibold text-action-primary"
      >
        <User className="size-3.5" /> Back to workforce directory
      </button>

      {/* Overview header */}
      <div className="surface-card flex flex-wrap items-center gap-4 bg-bg-surface p-4">
        {"photo_url" in w && w.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={String(w.photo_url)} alt="" className="size-14 rounded-full object-cover" />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-bg-elevated text-lg font-bold text-text-muted">
            {String(w.name ?? "?").slice(0, 1)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-text-primary">{String(w.name)}</p>
          <p className="text-xs text-text-muted">
            {String(w.role)}
            {"designation" in w && w.designation ? ` · ${String(w.designation)}` : ""}
            {"location_name" in w && w.location_name ? ` · ${String(w.location_name)}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap gap-2 text-[10px]">
            <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-text-secondary">
              ID {String(w.unique_id ?? w.id)}
            </span>
            <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-text-secondary">
              Status {String(w.status)}
            </span>
            {w.currentDuty ? (
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-600">
                On duty · {String((w.currentDuty as Record<string, unknown>).post_name ?? "post")}
              </span>
            ) : (
              <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-text-muted">No active duty</span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`min-h-8 rounded-md px-3 text-xs font-semibold ${
              tab === t.key
                ? "bg-action-primary text-white"
                : "bg-bg-elevated text-text-secondary hover:bg-bg-surface"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "history" && (
        <div className="surface-card bg-bg-surface p-3">
          <Table
            headers={["Assignment", "Post", "Scheduled", "Actual start", "Actual end", "Status"]}
            rows={d.shiftHistory.map((r) => ({
              ...r,
              Scheduled: `${fmtTime(r.scheduled_start)} → ${fmtTime(r.scheduled_end)}`,
              "Actual start": fmtTime(r.actual_start),
              "Actual end": fmtTime(r.actual_end),
            }))}
          />
        </div>
      )}

      {tab === "hours" && (
        <div className="surface-card space-y-3 bg-bg-surface p-4">
          <p className="text-xs text-text-muted">{hours.note}</p>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[10px] uppercase text-text-muted">This week</p>
              <p className="text-lg font-bold text-text-primary">{fmtDuration(hours.weekly.thisWeek)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-text-muted">Last week</p>
              <p className="text-lg font-bold text-text-primary">{fmtDuration(hours.weekly.lastWeek)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-text-muted">This month (30d)</p>
              <p className="text-lg font-bold text-text-primary">{fmtDuration(hours.monthly)}</p>
            </div>
          </div>
          <p className="text-[10px] text-text-muted">Daily (last 7 days)</p>
          <div className="flex gap-1.5">
            {hours.daily.map((d) => (
              <div key={d.date} className="flex-1">
                <div className="flex h-16 items-end">
                  <div
                    className="w-full rounded-t bg-action-primary/70"
                    style={{ height: `${Math.min(100, (d.seconds / 43200) * 100)}%` }}
                    title={fmtDuration(d.seconds)}
                  />
                </div>
                <p className="mt-1 text-center text-[9px] text-text-muted">{d.date.slice(5)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "handovers" && (
        <div className="surface-card bg-bg-surface p-3">
          <Table
            headers={["Handover", "Post", "Direction", "Method", "Completed"]}
            rows={d.handovers.map((r) => ({
              ...r,
              Completed: fmtTime(r.completed_at),
            }))}
          />
        </div>
      )}

      {tab === "gate" && (
        <div className="surface-card bg-bg-surface p-3">
          <Table
            headers={["Direction", "Location", "Time"]}
            rows={d.gateActivity.map((r) => ({
              Direction: r.direction,
              Location: r.location_name,
              Time: fmtTime(r.timestamp),
            }))}
          />
        </div>
      )}

      {tab === "incidents" && (
        <div className="surface-card bg-bg-surface p-3">
          <Table
            headers={["Severity", "Title", "Reported"]}
            rows={d.incidents.map((r) => ({
              Severity: r.severity,
              Title: r.title,
              Reported: fmtTime(r.timestamp),
            }))}
          />
        </div>
      )}

      {tab === "audit" && (
        <div className="surface-card bg-bg-surface p-3">
          <Table
            headers={["Action", "When"]}
            rows={d.audit.map((r) => ({
              Action: String(r.action ?? "—"),
              When: fmtTime(r.timestamp),
            }))}
          />
        </div>
      )}
    </div>
  );
}

export function WorkforceDirectory() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);

  const { data, loading, refresh } = useApiResource<WorkerResponse>("/api/supervisor/workers", {
    ttlMs: 30_000,
  });

  const exportCsv = useCallback(() => {
    window.open(
      "/api/supervisor/reports/csv?report=duty_records",
      "_blank"
    );
  }, []);

  const workers = data?.data.workers ?? [];

  const filtered = useMemo(
    () =>
      workers.filter((w) => {
        if (roleFilter !== "all" && w.role !== roleFilter) return false;
        if (statusFilter !== "all" && (w.status ?? "ABSENT") !== statusFilter) return false;
        if (search) {
          const q = search.toLowerCase();
          if (
            !w.name.toLowerCase().includes(q) &&
            !(w.uniqueId ?? "").toLowerCase().includes(q)
          )
            return false;
        }
        return true;
      }),
    [workers, roleFilter, statusFilter, search]
  );

  if (selected)
    return <WorkerProfile workerId={selected} onBack={() => setSelected(null)} />;

  const roles = Array.from(new Set(workers.map((w) => w.role).filter(Boolean))) as string[];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-2.5 size-4 text-text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or worker ID…"
            className="surface-card min-h-11 w-full bg-bg-surface py-2 pl-9 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="surface-card min-h-11 bg-bg-surface px-3 py-2 text-xs text-text-primary focus:outline-none"
        >
          <option value="all">All roles</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="surface-card min-h-11 bg-bg-surface px-3 py-2 text-xs text-text-primary focus:outline-none"
        >
          <option value="all">All status</option>
          <option value="IN">In campus</option>
          <option value="OUT">Out of campus</option>
          <option value="ABSENT">Absent</option>
        </select>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-bg-elevated px-3 text-xs font-semibold text-text-secondary"
        >
          <Download className="size-3.5" /> Export
        </button>
      </div>

      {loading && filtered.length === 0 ? (
        <ListSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No workers found"
          description="No workforce records match the current filters."
          reason="clear_queue"
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
          <ul className="divide-y divide-border">
            {filtered.map((w) => {
              const statusDot =
                w.status === "IN"
                  ? "bg-action-primary"
                  : w.status === "OUT"
                    ? "bg-action-warning"
                    : "bg-action-danger";
              return (
                <li
                  key={w.userId}
                  onClick={() => setSelected(w.userId)}
                  className="flex cursor-pointer items-center gap-3 p-3 text-xs transition hover:bg-bg-elevated"
                >
                  <span className={`size-3 shrink-0 rounded-full ${statusDot}`} title={w.status ?? "unknown"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-text-primary">{w.name}</p>
                    <p className="text-[10px] text-text-muted">
                      {w.uniqueId ?? w.userId} · {w.role}
                      {w.locationName ? ` · ${w.locationName}` : ""}
                    </p>
                  </div>
                  {w.firstIn && (
                    <span className="shrink-0 text-[10px] text-text-muted">
                      in {new Date(w.firstIn).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                  <span className="shrink-0 text-[10px] font-semibold text-action-primary">Profile →</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
