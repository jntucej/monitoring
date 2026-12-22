"use client";

/**
 * WorkforceAttendancePanel — the staff / faculty / security / worker side of
 * attendance. The student register is class-based; the workforce is tracked by
 * gate movement (and, for workers, the worker shift ledger). This panel shows
 * when each person came in, when they left, their complete movement record for
 * the selected day, and lets an admin record a manual IN/OUT or a correction.
 *
 * Data: GET  /api/admin/workforce/attendance?date=&category=
 * Action: POST /api/admin/workforce/attendance { action, personId, direction, reason? }
 */
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  HardHat,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import { postJson } from "@/lib/utils";
import {
  EntityInspector,
  KVPairs,
  ActionRow,
  type EntityInspection,
} from "@/components/shared/EntityInspector";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";

type Category = "faculty" | "staff" | "security" | "worker";

interface Movement {
  id: string;
  direction: "IN" | "OUT";
  timestamp: string;
  locationName: string | null;
  reason: string | null;
  isManual: boolean;
  isCorrection: boolean;
  source: "gate" | "worker";
}

interface Person {
  id: string;
  name: string;
  role: string;
  category: Category;
  employeeId: string | null;
  designation: string | null;
  department: string | null;
  firstIn: string | null;
  lastOut: string | null;
  lastDirection: "IN" | "OUT" | null;
  status: "on_campus" | "left" | "absent";
  late: boolean;
  movementCount: number;
  loopholeRisk: boolean;
  unresolvedExit: boolean;
  movements: Movement[];
}

interface Summary {
  total: number;
  present: number;
  onCampus: number;
  left: number;
  absent: number;
  late: number;
  movements: number;
  loopholes: number;
  unresolvedExits: number;
  byCategory: Record<Category, number>;
}

interface Resp {
  success: boolean;
  data: { date: string; category: string; summary: Summary; people: Person[] };
}

const CATEGORY_META: Record<Category, { label: string; icon: typeof Briefcase; tone: string }> = {
  faculty: { label: "Faculty", icon: GraduationCap, tone: "text-action-info" },
  staff: { label: "Staff", icon: Briefcase, tone: "text-text-secondary" },
  security: { label: "Security", icon: ShieldCheck, tone: "text-action-warning" },
  worker: { label: "Workers", icon: HardHat, tone: "text-action-success" },
};

const STATUS_META = {
  on_campus: { label: "On campus", tone: "bg-action-success/10 text-action-success", icon: UserCheck },
  left: { label: "Left", tone: "bg-action-info/10 text-action-info", icon: LogOut },
  absent: { label: "Absent", tone: "bg-action-danger/10 text-action-danger", icon: XCircle },
} as const;

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function fmtDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const CATEGORY_FILTERS: Array<{ key: Category | "all"; label: string }> = [
  { key: "all", label: "All" },
  { key: "faculty", label: "Faculty" },
  { key: "staff", label: "Staff" },
  { key: "security", label: "Security" },
  { key: "worker", label: "Workers" },
];

export function WorkforceAttendancePanel() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Person awaiting confirmation before a manual/correct action is recorded. */
  const [confirmTarget, setConfirmTarget] = useState<{
    person: Person;
    direction: "IN" | "OUT";
    action: "mark" | "correct";
  } | null>(null);

  const url = `/api/admin/workforce/attendance?date=${date}&category=${category}`;
  const { data, loading, error, refresh } = useApiResource<Resp>(url, { ttlMs: 15_000 });

  const summary = data?.data?.summary;
  const all = useMemo(() => data?.data?.people ?? [], [data]);

  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((p) =>
      `${p.name} ${p.employeeId ?? ""} ${p.role} ${p.department ?? ""} ${p.designation ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [all, search]);

  const selected = useMemo(
    () => all.find((p) => p.id === selectedId) ?? null,
    [all, selectedId],
  );

  async function act(person: Person, direction: "IN" | "OUT", action: "mark" | "correct" = "mark") {
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      const body: Record<string, unknown> = {
        action,
        personId: person.id,
        direction,
      };
      if (reason.trim()) body.reason = reason.trim();
      if (action === "correct" && person.movements.length > 0) {
        body.logId = person.movements[person.movements.length - 1].id;
      }
      await postJson("/api/admin/workforce/attendance", body);
      setNotice(
        `${action === "correct" ? "Correction" : "Manual"} ${direction} recorded for ${person.name}.`,
      );
      setReason("");
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not record the movement.");
    } finally {
      setBusy(false);
    }
  }

  const inspection: EntityInspection | null = selected
    ? {
        kind: "workforce-attendance",
        title: selected.name,
        subtitle: [selected.employeeId, selected.designation, selected.department?.toUpperCase()]
          .filter(Boolean)
          .join(" · "),
        status: (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              STATUS_META[selected.status].tone
            }`}
          >
            {STATUS_META[selected.status].label}
            {selected.late && (
              <span className="ml-1 inline-flex items-center gap-1 text-action-warning">
                <AlertTriangle className="h-3 w-3" aria-hidden /> Late
              </span>
            )}
          </span>
        ),
        sections: [
          {
            title: "Overview",
            content: (
              <KVPairs
                items={[
                  { label: "Role", value: selected.role.replaceAll("_", " ") },
                  { label: "Category", value: CATEGORY_META[selected.category].label },
                  { label: "Employee ID", value: selected.employeeId || "—" },
                  { label: "Department", value: selected.department?.toUpperCase() || "—" },
                  { label: "Day", value: fmtDay(date) },
                  { label: "Status", value: STATUS_META[selected.status].label },
                  { label: "First in", value: fmtTime(selected.firstIn) },
                  { label: "Last out", value: fmtTime(selected.lastOut) },
                  { label: "Records", value: String(selected.movementCount) },
                  ...(selected.loopholeRisk ? [{ label: "Loophole risk", value: "Missed scan (consecutive same-direction movements)" }] : []),
                  ...(selected.unresolvedExit ? [{ label: "Unresolved exit", value: "Never scanned out" }] : []),
                ]}
              />
            ),
          },
          {
            title: `Movement record (${selected.movementCount})`,
            content:
              selected.movements.length === 0 ? (
                <p className="text-xs text-text-muted">
                  No gate or shift movement recorded on this day.
                </p>
              ) : (
                <ol className="space-y-1.5">
                  {selected.movements.map((m) => (
                    <li
                      key={`${m.source}-${m.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                        {m.direction === "IN" ? (
                          <LogIn className="h-3.5 w-3.5 text-action-success" aria-hidden />
                        ) : (
                          <LogOut className="h-3.5 w-3.5 text-action-warning" aria-hidden />
                        )}
                        {m.direction}
                      </span>
                      <span className="font-mono text-text-secondary">{fmtTime(m.timestamp)}</span>
                      <span className="min-w-0 flex-1 truncate text-right text-text-muted">
                        {m.locationName || m.reason || m.source}
                        {m.isCorrection && " · correction"}
                        {m.isManual && !m.isCorrection && " · manual"}
                      </span>
                    </li>
                  ))}
                </ol>
              ),
          },
          {
            title: "Record a movement",
            content: (
              <div className="space-y-2">
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason / note (optional)"
                  aria-label="Reason for the manual movement"
                  className="min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                />
                <ActionRow>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmTarget({ person: selected, direction: "IN", action: "mark" })}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-action-success px-3 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <LogIn className="h-3.5 w-3.5" />}
                    Mark IN now
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmTarget({ person: selected, direction: "OUT", action: "mark" })}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-action-warning px-3 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <LogOut className="h-3.5 w-3.5" />}
                    Mark OUT now
                  </button>
                  {selected.movements.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmTarget({
                          person: selected,
                          direction:
                            selected.movements[selected.movements.length - 1].direction === "IN"
                              ? "OUT"
                              : "IN",
                          action: "correct",
                        })
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-text-primary hover:bg-bg-elevated disabled:opacity-50"
                    >
                      Correct last record
                    </button>
                  )}
                </ActionRow>
                <p className="text-[11px] text-text-muted">
                  Manual entries are attributed to you and flagged in the record. The gate
                  register and campus occupancy update immediately.
                </p>
              </div>
            ),
          },
        ],
      }
    : null;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col gap-3">
        <div
          className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto"
          role="group"
          aria-label="Filter by workforce category"
        >
          {CATEGORY_FILTERS.map((t) => {
            const active = category === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setCategory(t.key)}
                aria-pressed={active}
                className={`min-h-11 flex-1 rounded-full px-3 text-xs font-semibold transition-colors sm:flex-none sm:min-h-9 ${
                  active
                    ? "bg-action-primary text-white"
                    : "bg-bg-elevated text-text-secondary hover:text-text-primary"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-0 flex-1 sm:min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, dept"
              aria-label="Search workforce"
              className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            />
          </div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Attendance date"
            className="min-h-11 rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary"
          />
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-text-primary hover:bg-bg-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "On campus", value: summary?.onCampus ?? 0, tone: "text-action-success" },
          { label: "Present", value: summary?.present ?? 0, tone: "text-text-primary" },
          { label: "Left", value: summary?.left ?? 0, tone: "text-action-info" },
          { label: "Absent", value: summary?.absent ?? 0, tone: "text-action-danger" },
          { label: "Late", value: summary?.late ?? 0, tone: "text-action-warning" },
          { label: "Loopholes", value: summary?.loopholes ?? 0, tone: "text-action-danger" },
          { label: "Unresolved exits", value: summary?.unresolvedExits ?? 0, tone: "text-action-danger" },
          { label: "Movements", value: summary?.movements ?? 0, tone: "text-text-primary" },
        ].map((k) => (
          <div key={k.label} className="min-w-0 rounded-xl border border-border bg-bg-surface p-3 text-center">
            <p className={`text-xl font-bold tabular-nums ${k.tone}`}>{k.value}</p>
            <p className="text-[10px] uppercase tracking-wide text-text-muted">{k.label}</p>
          </div>
        ))}
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-action-success/25 bg-action-success/10 px-3 py-2 text-sm text-action-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          {notice}
        </div>
      )}
      {err && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-action-danger/25 bg-action-danger/10 px-3 py-2 text-sm text-action-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {err}
        </div>
      )}

      {/* Mobile cards */}
      <div className="space-y-2 md:hidden">
        {loading && people.length === 0 ? (
          <div className="surface-card flex items-center justify-center gap-2 p-6 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading workforce attendance…
          </div>
        ) : error ? (
          <div role="alert" className="surface-card p-6 text-center text-sm text-action-danger">
            Could not load workforce attendance. {error}
          </div>
        ) : people.length === 0 ? (
          <div className="surface-card p-6 text-center text-sm text-text-muted">
            No workforce records for {fmtDay(date)}.
          </div>
        ) : (
          people.map((p) => {
            const cat = CATEGORY_META[p.category];
            const st = STATUS_META[p.status];
            const CatIcon = cat.icon;
            const StIcon = st.icon;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className="surface-card flex min-h-11 w-full min-w-0 flex-col gap-2 bg-bg-surface p-3 text-left transition-colors hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <CatIcon className={`h-4 w-4 shrink-0 ${cat.tone}`} aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-text-primary">{p.name}</p>
                      <p className="truncate text-[11px] text-text-muted">
                        {[p.employeeId, p.department?.toUpperCase()].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${st.tone}`}>
                    <StIcon className="h-3 w-3" aria-hidden />
                    {st.label}
                  </span>
                </div>
                <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                  <span className="capitalize">{p.role.replaceAll("_", " ")}</span>
                  <span className="font-mono">In {fmtTime(p.firstIn)}</span>
                  <span className="font-mono">Out {fmtTime(p.lastOut)}</span>
                  <span>{p.movementCount} records</span>
                  {p.late && (
                    <span className="inline-flex items-center gap-1 font-medium text-action-warning">
                      <Clock className="h-3 w-3" aria-hidden /> Late
                    </span>
                  )}
                  {p.loopholeRisk && (
                    <span className="inline-flex items-center gap-1 font-medium text-action-danger" title="Missed scan detected: consecutive same-direction movements (IN-IN or OUT-OUT)">
                      <AlertTriangle className="h-3 w-3" aria-hidden /> Loophole
                    </span>
                  )}
                  {p.unresolvedExit && (
                    <span className="inline-flex items-center gap-1 font-medium text-action-danger" title="Never scanned out: last movement of the day was an IN">
                      <LogOut className="h-3 w-3" aria-hidden /> Exit not logged
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden min-w-0 overflow-x-auto rounded-xl border border-border bg-bg-surface md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-secondary">
              <th className="p-3 font-medium">Person</th>
              <th className="p-3 font-medium">Role</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">First in</th>
              <th className="p-3 font-medium">Last out</th>
              <th className="p-3 font-medium">Records</th>
            </tr>
          </thead>
          <tbody>
            {loading && people.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-text-muted">
                  <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />
                  Loading workforce attendance…
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-action-danger">
                  Could not load workforce attendance. {error}
                </td>
              </tr>
            ) : people.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-text-muted">
                  No workforce records for {fmtDay(date)}.
                </td>
              </tr>
            ) : (
              people.map((p) => {
                const cat = CATEGORY_META[p.category];
                const st = STATUS_META[p.status];
                const CatIcon = cat.icon;
                const StIcon = st.icon;
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className="cursor-pointer border-b border-border last:border-0 hover:bg-bg-elevated/50"
                  >
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <CatIcon className={`h-4 w-4 shrink-0 ${cat.tone}`} aria-hidden />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-text-primary">{p.name}</p>
                          <p className="truncate text-[11px] text-text-muted">
                            {[p.employeeId, p.department?.toUpperCase()].filter(Boolean).join(" · ") ||
                              "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="text-xs capitalize text-text-secondary">
                        {p.role.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${st.tone}`}
                      >
                        <StIcon className="h-3.5 w-3.5" aria-hidden />
                        {st.label}
                      </span>
                      {p.late && (
                        <span className="ml-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-action-warning">
                          <Clock className="h-3 w-3" aria-hidden /> Late
                        </span>
                      )}
                    </td>
                    <td className="p-3 font-mono text-xs text-text-secondary">{fmtTime(p.firstIn)}</td>
                    <td className="p-3 font-mono text-xs text-text-secondary">{fmtTime(p.lastOut)}</td>
                    <td className="p-3 text-xs text-text-muted">{p.movementCount}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p className="text-center text-[11px] text-text-muted">
        <CalendarDays className="mr-1 inline h-3 w-3" aria-hidden />
        {fmtDay(date)} · {summary?.total ?? 0} people · click a row for the full movement record
        and actions.
      </p>

      {/* Confirm before recording a manual / corrected movement (destructive log write). */}
      {confirmTarget && (
        <ConfirmDialog
          open
          onClose={() => setConfirmTarget(null)}
          title={`Record ${confirmTarget.action === "correct" ? "correction" : "manual entry"}?`}
          body={`Mark ${confirmTarget.direction} for ${confirmTarget.person.name} (${confirmTarget.person.employeeId ?? "no employee ID"}). This writes directly to the attendance log.`}
          confirmText={confirmTarget.action === "correct" ? "Correct record" : "Mark now"}
          onConfirm={() => {
            void act(confirmTarget.person, confirmTarget.direction, confirmTarget.action);
            setConfirmTarget(null);
          }}
        />
      )}

      <EntityInspector inspection={inspection} onClose={() => setSelectedId(null)} />
    </div>
  );
}
