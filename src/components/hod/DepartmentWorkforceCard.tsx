"use client";

/**
 * DepartmentWorkforceCard — the HOD's own branch workforce, categorized.
 *
 * Shows everyone whose department matches the HOD's department: faculty,
 * staff, security and workers, grouped by category, with today's first-in /
 * last-out and full movement record. Data comes from /api/hod/workforce,
 * which is department-scoped server-side (an HOD can never read another
 * department's roster).
 *
 * Wired onto /hod/home (Today) and used as the summary header on
 * /hod/faculty/attendance.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  GraduationCap,
  HardHat,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import {
  EntityInspector,
  KVPairs,
  type EntityInspection,
} from "@/components/shared/EntityInspector";
import type {
  WorkforceCategory,
  WorkforcePerson,
  WorkforceSummary,
} from "@/lib/workforce/attendance";

interface CategoryGroup {
  key: WorkforceCategory;
  label: string;
  count: number;
  onCampus: number;
  absent: number;
  late: number;
  people: WorkforcePerson[];
}

interface Resp {
  success: boolean;
  data: {
    department: { id: string; code: string; name: string } | null;
    date: string;
    summary: WorkforceSummary;
    categories: CategoryGroup[];
    byStaffCategory: Record<string, number>;
  };
}

const CATEGORY_ICON: Record<WorkforceCategory, typeof Briefcase> = {
  faculty: GraduationCap,
  staff: Briefcase,
  security: ShieldCheck,
  worker: HardHat,
};

const CATEGORY_TONE: Record<WorkforceCategory, string> = {
  faculty: "text-sky-400",
  staff: "text-violet-400",
  security: "text-amber-400",
  worker: "text-emerald-400",
};

const STAFF_CATEGORY_LABEL: Record<string, string> = {
  teaching_faculty: "Teaching faculty",
  assistant_professor: "Assistant professor",
  associate_professor: "Associate professor",
  professor: "Professor",
  hod: "HOD",
  lab_assistant: "Lab assistant",
  office_staff: "Office staff",
  support_staff: "Support staff",
  security: "Security",
  maintenance: "Maintenance",
  canteen: "Canteen",
  driver: "Driver",
  other: "Other",
};

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function statusMeta(p: WorkforcePerson) {
  if (p.status === "on_campus")
    return { label: "On campus", tone: "bg-emerald-500/10 text-action-success", icon: UserCheck };
  if (p.status === "left")
    return { label: "Left", tone: "bg-sky-500/10 text-sky-400", icon: LogOut };
  return { label: "Absent", tone: "bg-rose-500/10 text-action-danger", icon: XCircle };
}

export function DepartmentWorkforceCard({ compact = false }: { compact?: boolean }) {
  const { data, loading, error, refresh } = useApiResource<Resp>("/api/hod/workforce", {
    ttlMs: 30_000,
  });
  const [activeKey, setActiveKey] = useState<WorkforceCategory | "all">("all");
  const [staffSub, setStaffSub] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const summary = data?.data?.summary;
  const categories = useMemo(() => data?.data?.categories ?? [], [data]);
  const byStaffCategory = useMemo(
    () => data?.data?.byStaffCategory ?? {},
    [data],
  );
  const all = useMemo(
    () => categories.flatMap((c) => c.people),
    [categories],
  );

  const shown = useMemo(() => {
    let list = activeKey === "all" ? all : categories.find((c) => c.key === activeKey)?.people ?? [];
    if (activeKey === "staff" && staffSub !== "all") {
      list = list.filter((p) => (p.staffCategory ?? "unclassified") === staffSub);
    }
    return compact ? list.slice(0, 8) : list;
  }, [activeKey, all, categories, compact, staffSub]);

  const selected = useMemo(
    () => all.find((p) => p.id === selectedId) ?? null,
    [all, selectedId],
  );

  const inspection: EntityInspection | null = selected
    ? {
        kind: "workforce-attendance",
        title: selected.name,
        subtitle: [selected.employeeId, selected.designation ?? selected.staffCategory]
          .filter(Boolean)
          .join(" · "),
        status: (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusMeta(selected).tone}`}>
            {statusMeta(selected).label}
          </span>
        ),
        sections: [
          {
            title: "Overview",
            content: (
              <KVPairs
                items={[
                  { label: "Role", value: selected.role.replaceAll("_", " ") },
                  { label: "Category", value: selected.category },
                  {
                    label: "Staff type",
                    value: selected.staffCategory
                      ? STAFF_CATEGORY_LABEL[selected.staffCategory] ?? selected.staffCategory
                      : "—",
                  },
                  { label: "Department", value: selected.department?.toUpperCase() || "—" },
                  { label: "First in", value: fmtTime(selected.firstIn) },
                  { label: "Last out", value: fmtTime(selected.lastOut) },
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
                <p className="text-xs text-text-muted">No movement recorded today.</p>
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
                      </span>
                    </li>
                  ))}
                </ol>
              ),
          },
        ],
      }
    : null;

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">Department workforce</h3>
          <p className="text-xs text-text-muted">
            {data?.data?.department
              ? `${data.data.department.name} · faculty, staff, security and workers under your department`
              : "Faculty and staff assigned to your department"}
          </p>
        </div>
        <Link
          href="/hod/faculty/attendance"
          className="inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline"
        >
          Full attendance <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {loading && all.length === 0 ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-text-muted">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Loading department workforce…
        </div>
      ) : error ? (
        <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-action-danger">
          Could not load department workforce.{" "}
          <button type="button" onClick={() => void refresh()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : all.length === 0 ? (
        <p className="mt-4 text-sm text-text-muted">
          No faculty or staff are assigned to your department yet. Assign a department to a user to
          see them here.
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Present", value: `${summary?.present ?? 0}/${summary?.total ?? 0}`, tone: "text-text-primary" },
              { label: "On campus", value: summary?.onCampus ?? 0, tone: "text-action-success" },
              { label: "Late", value: summary?.late ?? 0, tone: "text-action-warning" },
              { label: "Absent", value: summary?.absent ?? 0, tone: "text-action-danger" },
              { label: "Loopholes", value: summary?.loopholes ?? 0, tone: "text-action-danger" },
              { label: "Unresolved exits", value: summary?.unresolvedExits ?? 0, tone: "text-action-danger" },
            ].map((k) => (
              <div key={k.label} className="rounded-lg border border-border bg-bg-surface p-2 text-center">
                <p className={`text-lg font-bold ${k.tone}`}>{k.value}</p>
                <p className="text-[10px] uppercase tracking-wide text-text-muted">{k.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => {
                setActiveKey("all");
                setStaffSub("all");
              }}
              aria-pressed={activeKey === "all"}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeKey === "all"
                  ? "bg-action-primary text-white"
                  : "bg-[var(--bg-raised)] text-text-secondary hover:text-text-primary"
              }`}
            >
              All {summary?.total ?? 0}
            </button>
            {categories.map((c) => {
              const Icon = CATEGORY_ICON[c.key];
              const active = activeKey === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => {
                    setActiveKey(c.key);
                    setStaffSub("all");
                  }}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-action-primary text-white"
                      : "bg-[var(--bg-raised)] text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <Icon className={`h-3 w-3 ${active ? "" : CATEGORY_TONE[c.key]}`} aria-hidden />
                  {c.label} {c.count}
                </button>
              );
            })}
          </div>

          {activeKey === "staff" && Object.keys(byStaffCategory).length > 0 && (
            <div
              className="mt-2 flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter staff by type"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Staff type
              </span>
              <button
                type="button"
                onClick={() => setStaffSub("all")}
                aria-pressed={staffSub === "all"}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  staffSub === "all"
                    ? "bg-text-primary text-bg-base"
                    : "bg-[var(--bg-raised)] text-text-secondary hover:text-text-primary"
                }`}
              >
                All
              </button>
              {Object.entries(byStaffCategory)
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .map(([key, count]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStaffSub(key)}
                    aria-pressed={staffSub === key}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      staffSub === key
                        ? "bg-text-primary text-bg-base"
                        : "bg-[var(--bg-raised)] text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {STAFF_CATEGORY_LABEL[key] ?? key} {count}
                  </button>
                ))}
            </div>
          )}

          {shown.length === 0 ? (
            <p className="mt-3 text-xs text-text-muted">No people in this category.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {shown.map((p) => {
                const st = statusMeta(p);
                const StIcon = st.icon;
                const CatIcon = CATEGORY_ICON[p.category];
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className="flex w-full items-center gap-2 py-2 text-left hover:bg-[var(--bg-raised)]/50"
                    >
                      <CatIcon className={`h-4 w-4 shrink-0 ${CATEGORY_TONE[p.category]}`} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-text-primary">{p.name}</p>
                        <p className="truncate text-[11px] text-text-muted">
                          {p.designation ||
                            (p.staffCategory ? STAFF_CATEGORY_LABEL[p.staffCategory] ?? p.staffCategory : null) ||
                            p.role.replaceAll("_", " ")}
                        </p>
                      </div>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.tone}`}>
                        <StIcon className="h-3 w-3" aria-hidden />
                        {st.label}
                      </span>
                      {p.loopholeRisk && (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-action-danger/10 text-action-danger">
                          <AlertTriangle className="h-3 w-3" aria-hidden />
                          Loophole
                        </span>
                      )}
                      {p.unresolvedExit && (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-action-danger/10 text-action-danger">
                          <LogOut className="h-3 w-3" aria-hidden />
                          Exit not logged
                        </span>
                      )}
                      <span className="hidden w-24 text-right font-mono text-[11px] text-text-muted sm:inline">
                        {fmtTime(p.firstIn)} – {fmtTime(p.lastOut)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {compact && all.length > shown.length && activeKey === "all" && (
            <Link
              href="/hod/faculty/attendance"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline"
            >
              View all {all.length} people <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          )}
        </>
      )}

      <EntityInspector inspection={inspection} onClose={() => setSelectedId(null)} />
    </div>
  );
}
