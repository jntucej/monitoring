"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { useCatalog } from "@/hooks/useCatalog";
import { EmptyState } from "@/components/shared/EmptyState";
import { DataTable } from "@/components/ui/DataTable";
import {
  useEntityInspector,
  EntityInspectorPanel,
} from "@/components/shared/useEntityInspector";
import {
  buildStaffRosterRowInspection,
  type StaffRosterRowRecord,
} from "./entityInspectionModels";
import type {
  RosterOverflow,
  StaffRosterRow,
} from "@/lib/staff-roster-contract";
import { KpiCard } from "./KpiCard";
import { ListSkeleton } from "./ListSkeleton";
import Link from "next/link";
import { Clock, MapPin, UserCircle, CalendarDays } from "lucide-react";

/**
 * StaffRosterView — the leadership-tier "People → Staff" register.
 *
 * Renders the 5-category staff taxonomy (from /api/config/catalog) with a
 * KPI strip (total / active / open approvals / open watches) and a per-group
 * roster table. Each row opens the "earth"-level Entity Inspector
 * (buildStaffRosterRowInspection): identity + today's gate state →
 * assignment context (designation, department, SLA load) → CTA to the full
 * person record. Category pills filter in-page; no navigation is lost.
 */

interface RosterGroup {
  category: string;
  label: string;
  count: number;
  active: number;
  open_approvals: number;
  open_watches: number;
  rows: StaffRosterRow[];
}

interface RosterResponse {
  success?: boolean;
  data: {
    date: string;
    total: number;
    active: number;
    open_approvals: number;
    open_watches: number;
    groups: RosterGroup[];
    /** Control-overflow indicators (rules 1 & 4) — SLA + circuit state. */
    overflow?: RosterOverflow;
  };
}

export function StaffRosterView() {
  const { catalog } = useCatalog();
  const { data, loading } = useApiResource<RosterResponse>(
    "/api/staff/roster",
    { ttlMs: 60_000, enabled: true },
  );

  const {
    inspection,
    inspect,
    closeInspection,
  } = useEntityInspector();

  const router = useRouter();
  const searchParams = useSearchParams();

  // Category deep-link: /principal/staff?category=academic_exam.
  const urlCategory = searchParams.get("category");
  const activeCategory = urlCategory ?? null;

  const setCategory = (next: string | null) => {
    const sp = new URLSearchParams(searchParams.toString());
    if (next) sp.set("category", next);
    else sp.delete("category");
    const qs = sp.toString();
    router.replace(qs ? `/principal/staff?${qs}` : "/principal/staff", {
      scroll: false,
    });
  };

  const d = data?.data;

  // Category labels / order come from the catalog (zero-hardcoding).
  const categories = useMemo(() => {
    const cats = catalog?.staffCategories;
    if (!cats || cats.length === 0) return [];
    return [...cats].sort((a, b) => a.order - b.order);
  }, [catalog]);

  // Server already groups rows by category; group-by-key map for pills.
  const groupsByCategory = useMemo(() => {
    const m = new Map<string, RosterGroup>();
    for (const g of d?.groups ?? []) m.set(g.category, g);
    return m;
  }, [d]);

  // Free-text search (in-page, not a URL param).
  const [query, setQuery] = useState("");

  const visibleGroups = useMemo(() => {
    const all = d?.groups ?? [];
    const filtered = activeCategory
      ? all.filter((g) => g.category === activeCategory)
      : all;
    if (!query) return filtered;
    const q = query.toLowerCase();
    return filtered
      .map((g) => ({
        ...g,
        rows: g.rows.filter((r) =>
          r.name.toLowerCase().includes(q) ||
          (r.designation || "").toLowerCase().includes(q) ||
          (r.role || "").toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.rows.length > 0);
  }, [d, activeCategory, query]);

  const openInspector = (row: StaffRosterRowRecord) => {
    inspect(buildStaffRosterRowInspection(row));
  };

  const renderGroup = (g: RosterGroup) => (
    <section key={g.category} className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-text-primary">
          {g.label}
          <span className="ml-2 text-xs font-normal text-text-muted">
            {g.count}
            {g.open_approvals > 0 && (
              <span className="ml-2 text-amber-500">
                · {g.open_approvals} open
              </span>
            )}
          </span>
        </h2>
      </div>
      <DataTable<StaffRosterRowRecord>
        onRowClick={openInspector}
        mobileLayout="cards"
        columns={[
          { header: "Name", accessor: (r) => r.name },
          { header: "Designation", accessor: (r) => r.designation ?? "—" },
          {
            header: "Department",
            accessor: (r) =>
              r.department_name
                ? `${r.department_name}${r.department_code ? ` (${r.department_code})` : ""}`
                : "—",
          },
          {
            header: "On Campus",
            accessor: (r) =>
              r.current_status === "IN" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                  <span className="size-1.5 rounded-full bg-emerald-500" /> IN
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-600">
                  <span className="size-1.5 rounded-full bg-rose-500" /> OUT
                </span>
              ),
          },
          {
            // P11: in/out times + 7-day attendance summary
            header: "In / Out",
            accessor: (r) => (
              <div className="space-y-0.5">
                <p className="text-[10px] text-text-muted">
                  In: {r.first_in ? new Date(r.first_in).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : "—"}
                </p>
                <p className="text-[10px] text-text-muted">
                  Out: {r.last_out ? new Date(r.last_out).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : "—"}
                </p>
              </div>
            ),
          },
          {
            header: "Open approvals",
            accessor: (r) => (
              <span
                className={
                  (r.open_approvals ?? 0) > 0
                    ? "font-semibold text-amber-500"
                    : "text-text-muted"
                }
              >
                {r.open_approvals ?? 0}
              </span>
            ),
          },
        ]}
        data={g.rows}
        keyExtractor={(r) => r.user_id}
      />
    </section>
  );

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-semibold text-text-primary">
          Staff Roster
        </h1>
        <p className="text-xs text-text-muted">
          Leadership-tier view across the 5 staff categories — drill into any
          individual candidate.
        </p>
      </header>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <KpiCard
          label="Total staff"
          value={d?.total ?? "—"}
          onClick={() => setCategory(null)}
        />
        <KpiCard
          label="Active today"
          value={d?.active ?? "—"}
          tone="ok"
          onClick={() => setCategory(null)}
        />
        <KpiCard
          label="Open approvals"
          value={d?.open_approvals ?? 0}
          tone={
            (d?.open_approvals ?? 0) > 0 ? "warn" : "neutral"
          }
        />
        <KpiCard
          label="Open watches"
          value={d?.open_watches ?? 0}
          tone={
            (d?.open_watches ?? 0) > 0 ? "warn" : "neutral"
          }
        />
        <KpiCard
          label="Currently IN"
          value={(d?.groups ?? []).reduce((s, g) => s + g.rows.filter((r) => r.current_status === "IN").length, 0)}
          tone="ok"
          onClick={() => setCategory(null)}
        />
      </div>

      {/* P11: Attendance deep-link — 7-day history + in/out log */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/principal/people/attendance"
          className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-action-primary hover:bg-bg-elevated"
        >
          7-Day Staff Attendance &rarr;
        </Link>
        <Link
          href="/principal/people/presence"
          className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          Live Presence Map
        </Link>
        <p className="text-[11px] text-text-muted">
          Click any row for the full inspector: gate state, assignment, open watches.
        </p>
      </div>

      {/* Control-overflow strip (rules 1 & 4): breached SLA + circuit state */}
      {(() => {
        const ov = d?.overflow;
        if (!ov) return null;
        const breachTotal = (ov.sla_cells ?? []).reduce(
          (s, c) => s + c.breached,
          0,
        );
        const watchBreached = ov.breached_watches ?? 0;
        const hasOverflow =
          breachTotal > 0 || watchBreached > 0 || ov.llm_circuit_open;
        if (!hasOverflow) {
          return (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-xs text-text-primary">
              <span className="font-semibold text-emerald-500">
                No overflow.
              </span>{" "}
              No breached SLA stages, no overdue watches
              {ov.llm_circuit_open
                ? ", but deterministic Fast-Lookup Mode is ON (LLM circuit open)."
                : "."}
            </div>
          );
        }
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-500">
                SLA overflow
              </div>
              <div className="text-lg font-bold text-text-primary">
                {breachTotal}
                <span className="ml-1 text-xs font-normal text-text-muted">
                  breached across{" "}
                  {ov.sla_cells.filter((c) => c.breached > 0).length} stages
                </span>
              </div>
              <ul className="mt-1 space-y-0.5 text-[11px] text-text-muted">
                {(ov.sla_cells ?? [])
                  .filter((c) => c.breached > 0)
                  .map((c) => (
                    <li key={c.stage}>
                      {c.stage}: {c.breached}/{c.total} breached
                    </li>
                  ))}
              </ul>
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-500">
                Watch overflow
              </div>
              <div className="text-lg font-bold text-text-primary">
                {watchBreached}
                <span className="ml-1 text-xs font-normal text-text-muted">
                  of {ov.open_watches} watches breached
                </span>
              </div>
              <p className="mt-1 text-[11px] text-text-muted">
                Curfew / SLA / pass-expiry watches past due.
              </p>
            </div>
            <div
              className={
                "rounded-lg border px-4 py-2.5 " +
                (ov.llm_circuit_open
                  ? "border-rose-500/40 bg-rose-500/5"
                  : "border-border bg-bg-surface")
              }
            >
              <div
                className={
                  "text-[11px] font-semibold uppercase tracking-wide " +
                  (ov.llm_circuit_open ? "text-rose-500" : "text-text-muted")
                }
              >
                AI circuit breaker
              </div>
              <div className="text-lg font-bold text-text-primary">
                {ov.llm_circuit_open ? "OPEN" : "Closed"}
              </div>
              <p className="mt-1 text-[11px] text-text-muted">
                {ov.llm_circuit_open
                  ? "Deterministic Fast-Lookup Mode active (verified-KB/SQL)."
                  : "AI lookups nominal."}
              </p>
            </div>
          </div>
        );
      })()}

      {/* Category filter pills (from catalog, zero-hardcoding) */}
      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory(null)}
            className={
              "rounded-full px-3 py-1 text-xs font-semibold " +
              (activeCategory === null
                ? "bg-action-primary text-white"
                : "bg-bg-elevated text-text-primary hover:bg-bg-surface")
            }
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() =>
                setCategory(activeCategory === c.key ? null : c.key)
              }
              className={
                "rounded-full px-3 py-1 text-xs font-semibold " +
                (activeCategory === c.key
                  ? "bg-action-primary text-white"
                  : "bg-bg-elevated text-text-primary hover:bg-bg-surface")
              }
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {/* Search */}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search staff by name, designation or role…"
        className="w-full rounded border border-border bg-bg-elevated px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary"
        aria-label="Search staff roster"
      />

      {loading && !d ? (
        <ListSkeleton rows={5} />
      ) : visibleGroups.length === 0 ? (
        <EmptyState
          title="No staff match this filter"
          description={
            activeCategory
              ? `No rows in the "${
                  groupsByCategory.get(activeCategory)?.label ??
                  activeCategory
                }" category.`
              : "The staff roster is empty or unavailable."
          }
        />
      ) : (
        <div className="space-y-5">
          {visibleGroups.map(renderGroup)}
        </div>
      )}

      <EntityInspectorPanel
        inspection={inspection}
        onClose={closeInspection}
      />
    </div>
  );
}
