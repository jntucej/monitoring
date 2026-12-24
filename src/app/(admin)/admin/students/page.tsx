"use client";
import Link from "next/link";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { usePersistentQuery } from "@/hooks/usePersistentQuery";
import {Search, X, Home, Building2, ChevronRight, Mail, Phone, AlertTriangle, RotateCw}  from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { MiniStackedBar, MiniCountPills } from "@/components/admin/kit";
import { StudentRankingPanel } from "@/components/admin/StudentRankingPanel";
import { EntityInspector, KVPairs, InspectorButton } from "@/components/shared/EntityInspector";
import { HoverPreview, MetricPreview } from "@/components/shared/HoverPreview";
import { EmptyState } from "@/components/shared/EmptyState";
import { DataFreshness } from "@/components/shared/DataFreshness";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";
import { parseRollNumber } from "@/lib/rollNumber";
import type { Person, StudentDetails } from "@/lib/types";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";

/**
 * Admin Students — faceted student directory.
 *
 * One live source of truth: the `/api/students` roster (admin-scoped full
 * list, paged) for the table, and `/api/students/stats` for KPI + facet
 * counts (aggregated server-side over the whole scoped roster, canonical
 * restricted bucket, IST-day movement). Falls back to the loaded rows only
 * when the stats endpoint is unavailable, so a partial roster page never
 * masquerades as the campus total. Glass chrome + Mini* kit.
 */

interface StudentRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  roll: string | null;
  department: string | null;
  course: string | null;
  year: number | null;
  section: string | null;
  status: string;
  isHosteller: boolean;
  hostelBlock: string | null;
  roomNumber: string | null;
}

interface StudentsData {
  total: number;
  active: number;
  suspended: number;
  deprovisioned: number;
  onCampusToday: number;
  todayEntries: number;
  todayExits: number;
  rows: StudentRow[];
  byDepartment: Array<{ code: string; name: string; count: number }>;
  byYear: Array<{ year: string; count: number }>;
  byType: Array<{ type: string; label: string; count: number }>;
  byGender: Array<{ gender: string; count: number }>;
  /** false when /api/students/stats was unreachable — KPI values that come
   *  from it must render as unavailable, not zero. */
  statsOk: boolean;
  filtered: boolean;
  limit: number;
  offset: number;
}

const DEPT_COLORS: Record<string, string> = {
  CSE: "var(--action-primary)",
  IT: "var(--action-info)",
  ECE: "var(--action-success)",
  EEE: "var(--action-warning)",
  MECH: "var(--action-danger)",
};

function deptColor(code: string | null | undefined) {
  if (!code) return "var(--text-muted)";
  return DEPT_COLORS[code.toUpperCase()] ?? "var(--action-primary)";
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

interface RosterQuery {
  q?: string;
  departments?: string[];
  years?: string[];
  type?: "all" | "hosteller" | "day_scholar";
  sort?: "name" | "roll" | "department";
  order?: "asc" | "desc";
  offset?: number;
  limit?: number;
}

async function fetchStudents(q: RosterQuery = {}): Promise<StudentsData> {
  const headers = getAuthHeaders();
  const limit = q.limit ?? 50;
  const offset = q.offset ?? 0;
  const sp = new URLSearchParams();
  sp.set("limit", String(limit));
  sp.set("offset", String(offset));
  if (q.q?.trim()) sp.set("q", q.q.trim());
  if (q.departments?.length) sp.set("department", q.departments.join(","));
  if (q.years?.length) sp.set("year", q.years[0]);
  if (q.type && q.type !== "all") sp.set("type", q.type);
  if (q.sort) sp.set("sort", q.sort);
  if (q.order) sp.set("order", q.order);
  const [res, statsRes] = await Promise.all([
    fetch(`/api/students?${sp.toString()}`, { headers, cache: "no-store" }),
    fetch("/api/students/stats", { headers, cache: "no-store" }),
  ]);
  if (!res.ok) throw new Error(`students → ${res.status}`);
  const body = await res.json();
  const arr = (body?.data ?? body ?? []) as Person[];
  // The server reports the total for the CURRENT filtered view; without
  // filters it is the full roster. Never fall back to arr.length — that
  // would undercount on a paged response.
  const rosterTotal = Number(body?.total ?? arr.length);

  let stats: Record<string, any> | null = null;
  if (statsRes.ok) {
    try {
      const sb = await statsRes.json();
      stats = sb?.data ?? sb ?? null;
    } catch {
      stats = null;
    }
  }

  const rows: StudentRow[] = arr.map((p) => {
    const sd: Partial<StudentDetails> = p.studentDetails ?? {};
    const roll = (p.roll ?? p.uniqueId ?? sd.roll ?? "").toString();
    const decoded = roll ? parseRollNumber(roll) : null;
    return {
      id: p.id,
      name: p.fullName ?? p.name ?? "",
      email: p.email ?? null,
      phone: p.phone ?? null,
      roll: roll || null,
      department:
        decoded?.department ?? p.department ?? sd.department ?? null,
      course:
        decoded?.entryMode
          ? decoded.entryMode.startsWith("M.Tech") || decoded.entryMode.startsWith("PG")
            ? "M.Tech"
            : "B.Tech"
          : (p.course ?? sd.course ?? null),
      year: p.year ?? sd.year ?? null,
      section: p.section ?? sd.section ?? null,
      status: p.status ?? "ACTIVE",
      isHosteller: !!sd.hostelBlock,
      hostelBlock: (sd.hostelBlock ?? p.hostelBlock ?? null) as string | null,
      roomNumber: (sd.roomNumber ?? p.roomNumber ?? null) as string | null,
    };
  });

  // Facets computed from the live rows (fallback only — the canonical KPI
  // and facet source is /api/students/stats, aggregated server-side).
  const byDeptMap = new Map<string, number>();
  const byYearMap = new Map<string, number>();
  const genderMap = new Map<string, number>();
  let active = 0;
  let suspended = 0;
  let hostellers = 0;
  for (const [i, r] of rows.entries()) {
    if (r.department) byDeptMap.set(r.department, (byDeptMap.get(r.department) ?? 0) + 1);
    if (r.year) byYearMap.set(String(r.year), (byYearMap.get(String(r.year)) ?? 0) + 1);
    if (r.status === "ACTIVE") active += 1;
    // Canonical restricted bucket: SUSPENDED + LOCKED + DISABLED.
    if (r.status === "SUSPENDED" || r.status === "LOCKED" || r.status === "DISABLED") suspended += 1;
    if (r.isHosteller) hostellers += 1;
    const g = arr[i]?.studentDetails?.gender;
    if (g) genderMap.set(g, (genderMap.get(g) ?? 0) + 1);
  }

  // Canonical KPI/facet source: /api/students/stats aggregates the whole
  // scoped roster server-side (all statuses, restricted = SUSPENDED/LOCKED/
  // DISABLED, DEPROVISIONED terminal separate, IST-day movement). Fall back
  // to the loaded rows only when the stats endpoint is unavailable.
  const fallbackDepartment = Array.from(byDeptMap.entries())
    .map(([code, count]) => ({ code, name: code, count }))
    .sort((a, b) => b.count - a.count);
  const fallbackYear = Array.from(byYearMap.entries())
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year.localeCompare(b.year));
  const fallbackType = [
    { type: "hosteller", label: "Hostellers", count: hostellers },
    { type: "day_scholar", label: "Day scholars", count: rows.length - hostellers },
  ];

  const statsByType = Array.isArray(stats?.byType) ? stats.byType : null;
  const statsHostellerCount = statsByType
    ? statsByType
        .filter((t: any) => t.type === "HM" || t.type === "HF")
        .reduce((sum: number, t: any) => sum + Number(t.count ?? 0), 0)
    : null;
  const statsDayScholarCount = statsByType
    ? statsByType
        .filter((t: any) => t.type === "DM" || t.type === "DF")
        .reduce((sum: number, t: any) => sum + Number(t.count ?? 0), 0)
    : null;
  const statsTotal = stats ? Number(stats.total ?? 0) : null;

  const byDepartment = Array.isArray(stats?.byDepartment)
    ? stats.byDepartment.map((d: any) => ({
        code: String(d.code ?? "UNKNOWN"),
        name: String(d.name ?? d.code ?? "UNKNOWN"),
        count: Number(d.count ?? 0),
      }))
    : fallbackDepartment;
  const byYear = Array.isArray(stats?.byYear)
    ? stats.byYear.map((y: any) => ({
        year: String(y.year ?? "").replace(/^Year\s+/i, ""),
        count: Number(y.count ?? 0),
      }))
    : fallbackYear;
  const byType = statsByType
    ? [
        { type: "hosteller", label: "Hostellers", count: statsHostellerCount ?? 0 },
        { type: "day_scholar", label: "Day scholars", count: statsDayScholarCount ?? 0 },
      ]
    : fallbackType;

  return {
    total: statsTotal ?? rosterTotal,
    active: stats ? Number(stats.active ?? 0) : active,
    suspended: stats ? Number(stats.suspended ?? 0) : suspended,
    deprovisioned: stats ? Number(stats.deprovisioned ?? 0) : 0,
    onCampusToday: stats ? Number(stats.onCampusToday ?? 0) : 0,
    todayEntries: stats ? Number(stats.todayEntries ?? 0) : 0,
    todayExits: stats ? Number(stats.todayExits ?? 0) : 0,
    rows,
    byDepartment,
    byYear,
    byType,
    byGender: Array.isArray(stats?.byGender)
      ? stats.byGender.map((g: any) => ({
          gender: String(g.gender ?? ""),
          count: Number(g.count ?? 0),
        }))
      : Array.from(genderMap.entries()).map(([gender, count]) => ({
          gender,
          count,
        })),
    statsOk: stats !== null,
    filtered: Boolean(q?.q?.trim() || q?.departments?.length || q?.years?.length || (q?.type && q.type !== "all")),
    limit,
    offset,
  };
}

function AdminStudentsInner() {
  const [data, setData] = useState<StudentsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<number | null>(null);
  const [query, setQuery] = usePersistentQuery("gate-admin-students-query");
  const [deptFilter, setDeptFilter] = useState<string[]>([]);
  const [yearFilter, setYearFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<"all" | "hosteller" | "day_scholar">("all");
  const [active, setActive] = useState<StudentRow | null>(null);

  // Server-side view controls: page index (0-based), sort column + direction.
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<"name" | "roll" | "department">("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const PAGE_SIZE = 50;

  // Debounced search box: keystrokes shouldn't fire a roster query per char.
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Any filter/sort change invalidates the current page.
  useEffect(() => {
    setPage(0);
  }, [debouncedQuery, deptFilter, yearFilter, typeFilter, sort, order]);

  /** The standardized inspection model for a student row (overview → hostel → actions). */
  const studentInspection = active
    ? {
        kind: "student",
        title: active.name,
        subtitle: active.roll ?? active.id,
        status: (
          <span
            className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
              active.status === "ACTIVE"
                ? "bg-emerald-500/15 text-action-success"
                : "bg-rose-500/15 text-action-danger"
            }`}
          >
            {active.status}
          </span>
        ),
        sections: [
          {
            title: "Overview",
            content: (
              <KVPairs
                items={[
                  { label: "Department", value: active.department ?? "—" },
                  { label: "Course", value: active.course ?? "—" },
                  { label: "Year", value: String(active.year ?? "—") },
                  { label: "Section", value: active.section ?? "—" },
                  {
                    label: "Type",
                    value: active.isHosteller ? "Hosteller" : "Day scholar",
                  },
                  ...(active.email
                    ? [{ label: "Email", value: <span className="flex items-center gap-1"><Mail className="size-4" />{active.email}</span> }]
                    : []),
                  ...(active.phone
                    ? [{ label: "Phone", value: <span className="flex items-center gap-1"><Phone className="size-4" />{active.phone}</span> }]
                    : []),
                ]}
              />
            ),
          },
          ...(active.hostelBlock
            ? [{
                title: "Hostel",
                content: (
                  <KVPairs
                    columns={1}
                    items={[
                      { label: "Block", value: active.hostelBlock },
                      { label: "Room", value: active.roomNumber ?? "—" },
                    ]}
                  />
                ),
              }]
            : []),
          {
            title: "Actions",
            content: (
              <div className="flex flex-wrap gap-2">
                <InspectorButton
                  href={`/admin/students/${active.roll ?? active.id}`}
                  variant="primary"
                >
                  <ChevronRight className="size-3.5" /> Full profile
                </InspectorButton>
                <InspectorButton
                  href={`/admin/students/${active.roll ?? active.id}`}
                  variant="ghost"
                >
                  Movement history
                </InspectorButton>
              </div>
            ),
          },
        ],
        detailHref: `/admin/students/${active.roll ?? active.id}`,
        detailLabel: "View full profile",
      }
    : null;

  const load = useCallback(async () => {
    try {
      const result = await fetchStudents({
        q: debouncedQuery,
        departments: deptFilter,
        years: yearFilter,
        type: typeFilter,
        sort,
        order,
        offset: page * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      setData(result);
      setError(null);
      setLastFetched(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load students");
    }
  }, [debouncedQuery, deptFilter, yearFilter, typeFilter, sort, order, page]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  usePolling(load, { intervalMs: 60_000 });

  // Deep-link support: /admin/students?dept=CSE pre-selects the department filter.
  useEffect(() => {
    const dept = new URLSearchParams(window.location.search).get("dept");
    if (dept) setDeptFilter([dept.toUpperCase()]);
  }, []);

  // The server already applies search + filters + sort + paging, so the rows
  // are the authoritative view. (Legacy client-side filter removed: it
  // double-filtered a capped 500-row slice and silently dropped rows on
  // rosters larger than one page.)
  const rows = data?.rows ?? [];

  const toggleIn = (arr: string[], v: string, set: (n: string[]) => void) => {
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  };

  if (!data && !error) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-4 py-4 md:py-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Full student roster with department, year, and hostel state"
        why="Edit fields here with care — attendance % and pass eligibility update live for that student."
        contextLabel="Full student roster with department, year, and hostel state"
        statusSummary="Review current full student roster with department, year, and hostel state state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PresenceKpiStrip candidateType="STUDENT" />
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-card" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-card" />
      </div>
    );
  }





  const typeSegments = (data?.byType ?? []).map((t) => ({
    value: t.count,
    color: t.type === "hosteller" ? "var(--action-primary)" : "var(--action-info)",
  }));

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader
        title="Students"
        subtitle="Full student roster with department, year, and hostel state"
        onRefresh={load}
      />
      <div className="flex justify-end">
        <Link href="/admin/students/import" className="inline-flex items-center gap-1.5 rounded border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated">
          Bulk Import
        </Link>
      </div>

      {error && (
        <div className="surface-card bg-rose-500/5 p-3 text-sm" role="alert">
          <div className="flex items-start gap-3">
            <AlertTriangle className="size-4 text-action-danger shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium text-text-primary">Roster unavailable</p>
              <p className="text-xs text-text-muted mt-0.5">{error}</p>
            </div>
            <button
              onClick={() => { void load(); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated"
            >
              <RotateCw className="size-3.5" /> Retry
            </button>
          </div>
        </div>
      )}

      {/* KPI row — each card is a hover-preview entry point (the quick
          overview layer of the inspection hierarchy). */}
      {error && !data ? null : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <HoverPreview
          preview={
            <MetricPreview
              label="Total students"
              value={data?.total ?? 0}
              hint="Full roster across all departments and years"
            />
          }
        >
          <div className="surface-card p-4 h-full cursor-help">
            <p className="text-xs text-text-muted">Total students</p>
            <p className="text-2xl font-bold text-text-primary tabular-nums">
              {data?.total ?? 0}
            </p>
            {data && data.total > data.rows.length && (
              <p className="text-xs text-text-muted mt-1">
                Showing {data.rows.length} of {data.total} in table
              </p>
            )}
          </div>
        </HoverPreview>
        <HoverPreview
          preview={
            <MetricPreview
              label="By state"
              value={`${data?.active ?? 0} active · ${data?.suspended ?? 0} suspended · ${data?.deprovisioned ?? 0} deprovisioned`}
              hint="Suspended or locked students need a principal decision; deprovisioned are terminal offboarded"
            />
          }
        >
          <div className="surface-card p-4 h-full cursor-help">
            <p className="text-xs text-text-muted">Active</p>
            <p className="text-2xl font-bold text-action-primary tabular-nums">
              {data?.statsOk ? data.active : `${data?.active ?? 0}+`}
            </p>
            <MiniCountPills
              label={data?.statsOk ? "by state" : "by state (page-only, stats offline)"}
              counts={[data?.active ?? 0, data?.suspended ?? 0, data?.deprovisioned ?? 0]}
            />
          </div>
        </HoverPreview>
        <HoverPreview
          preview={
            <MetricPreview
              label="On campus today"
              value={data?.onCampusToday ?? 0}
              hint={`${data?.todayEntries ?? 0} entries · ${data?.todayExits ?? 0} exits so far today`}
            />
          }
        >
          <div className="surface-card p-4 h-full cursor-help">
            <p className="text-xs text-text-muted">On campus today</p>
            <p className="text-2xl font-bold text-action-info tabular-nums">
              {data?.statsOk ? data.onCampusToday : "—"}
            </p>
            <p className="text-xs text-text-muted">
              {data?.statsOk
                ? `${data.todayEntries} in · ${data.todayExits} out`
                : "presence telemetry unavailable"}
            </p>
          </div>
        </HoverPreview>
        <HoverPreview
          preview={
            <MetricPreview
              label="Hostellers"
              value={data?.byType.find((t) => t.type === "hosteller")?.count ?? 0}
              hint="Students with a hostel block assigned — curfew applies"
            />
          }
        >
          <div className="surface-card p-4 h-full cursor-help">
            <p className="text-xs text-text-muted">Hostellers</p>
            <p className="text-2xl font-bold text-unit-c tabular-nums">
              {data?.byType.find((t) => t.type === "hosteller")?.count ?? 0}
            </p>
            <MiniStackedBar label="by type" segments={typeSegments} />
          </div>
        </HoverPreview>
      </div>
      )}

      {lastFetched !== null && !error && (
        <div className="flex justify-end">
          <DataFreshness timestamp={lastFetched} autoRefresh />
        </div>
      )}

      {data && data.total === 0 && !error ? (
        <EmptyState
          title="No students in roster"
          description="The roster is empty. Add students from the import flow, or check that the admin scope has at least one enrolled record."
          action={
            <button
              onClick={() => { void load(); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs font-medium text-text-primary hover:bg-bg-elevated"
            >
              <RotateCw className="size-3.5" /> Reload roster
            </button>
          }
        />
      ) : null}

      {/* Honest attendance ranking from real attendance_records (top-of-class) */}
      {!error && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <StudentRankingPanel days={30} topN={15} />
          <StudentRankingPanel days={90} topN={15} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 section-offscreen">
        {/* Facet rail */}
        <WidgetBoundary title="Filters">
          <aside className="surface-card p-4 space-y-4 lg:sticky lg:top-4 self-start">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">
                Department
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(data?.byDepartment ?? []).map((d) => (
                  <button
                    key={d.code}
                    onClick={() => toggleIn(deptFilter, d.code, setDeptFilter)}
                    className={`text-xs px-2 py-1 transition ${
                      deptFilter.includes(d.code)
                        ? "bg-bg-elevated text-white"
                        : "text-text-primary"
                    }`}
                    style={deptFilter.includes(d.code) ? { background: deptColor(d.code) } : undefined}
                  >
                    {d.code} <span className="opacity-70">{d.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">
                Year
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(data?.byYear ?? []).map((y) => (
                  <button
                    key={y.year}
                    onClick={() => toggleIn(yearFilter, y.year, setYearFilter)}
                    className={`text-xs px-2 py-1 transition ${
                      yearFilter.includes(y.year)
                        ? "bg-action-primary/10 text-action-primary"
                        : "text-text-primary"
                    }`}
                  >
                    Year {y.year} <span className="opacity-70">{y.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">
                Type
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(["all", "hosteller", "day_scholar"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTypeFilter(t)}
                    className={`text-xs px-2 py-1 transition ${
                      typeFilter === t
                        ? "bg-action-primary/10 text-action-primary"
                        : "text-text-primary"
                    }`}
                  >
                    {t === "all" ? "All" : t === "hosteller" ? "Hostellers" : "Day scholars"}
                  </button>
                ))}
              </div>
            </div>

            {(deptFilter.length || yearFilter.length || typeFilter !== "all" || query) && (
              <button
                onClick={() => {
                  setDeptFilter([]);
                  setYearFilter([]);
                  setTypeFilter("all");
                  setQuery("");
                }}
                className="text-xs text-action-primary hover:underline flex items-center gap-1"
              >
                <X className="size-3.5" /> Clear filters
              </button>
            )}
          </aside>
        </WidgetBoundary>

        {/* Table */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, roll, or email…"
                className="surface-card w-full min-h-11 pl-9 pr-3 bg-bg-surface/40 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary/40"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-text-muted flex items-center gap-1.5">
                Sort
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="surface-card min-h-11 px-2 py-1.5 bg-bg-surface text-sm text-text-primary"
                >
                  <option value="name">Name</option>
                  <option value="roll">Roll</option>
                  <option value="department">Department</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setOrder((o) => (o === "asc" ? "desc" : "asc"))}
                className="surface-card min-h-11 px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated"
                aria-label={`Sort direction ${order}`}
              >
                {order === "asc" ? "A → Z" : "Z → A"}
              </button>
            </div>
          </div>

          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w160">
                <thead className="bg-bg-surface/60 text-text-muted text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">Student</th>
                    <th className="text-left px-4 py-2.5 font-medium">Department</th>
                    <th className="text-left px-4 py-2.5 font-medium">Year</th>
                    <th className="text-left px-4 py-2.5 font-medium">Type</th>
                    <th className="text-left px-4 py-2.5 font-medium">Room</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-text-muted">
                        No students match this view
                      </td>
                    </tr>
                  )}
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setActive(r)}
                      className="border-t border-border hover:bg-bg-surface/40 cursor-pointer"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="size-6 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                            style={{ background: deptColor(r.department) }}
                          >
                            {initials(r.name)}
                          </div>
                          <div className="min-w-4">
                            <p className="text-text-primary font-medium truncate">{r.name}</p>
                            <p className="text-xs text-text-muted font-mono">{r.roll ?? "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className="surface-card text-xs uppercase tracking-wide px-2 py-0.5 font-medium"
                          style={{
                            background: `${deptColor(r.department)}22`,
                            color: deptColor(r.department),
                          }}
                        >
                          {r.department ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs">{r.year ?? "—"}</td>
                      <td className="px-4 py-2.5">
                        {r.isHosteller ? (
                          <span className="flex items-center gap-1 text-xs text-unit-c">
                            <Home className="size-3.5" /> Hosteller
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-action-info">
                            <Building2 className="size-3.5" /> Day
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-text-muted">
                        {r.hostelBlock && r.roomNumber
                          ? `${r.hostelBlock}-${r.roomNumber}`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <ChevronRight className="w-4 h-4 text-text-muted" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Server-side pagination */}
          {data && data.total > data.limit && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-text-muted">
                Page {page + 1} · showing {rows.length} of {data.total}
                {data.filtered ? " matching students" : " students"}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="surface-card min-h-9 px-2.5 py-1 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={(page + 1) * data.limit >= data.total}
                  className="surface-card min-h-9 px-2.5 py-1 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <EntityInspector inspection={studentInspection} onClose={() => setActive(null)} />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

export default function AdminStudentsPage() {
  return (
    <AdminStudentsInner />
  );
}
