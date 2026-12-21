"use client";

/**
 * PeoplePresencePanel — the shared "campus people" infographic for the
 * executive dashboards (Principal, Vice-Principal) and reusable by Admin.
 *
 * It answers, at a glance and filterable:
 *   1. HOW MANY people are in / out / on campus — total + per-branch + per-hostel-block
 *      (stacked infographics, admin-style P/L/A colour language: green IN,
 *      rose OUT, amber unknown).
 *   2. CLICK each metric → a filtered roster of WHO is in / out, by branch
 *      and by hostel block (the clickable "who" drill-down).
 *   3. AT-RISK flags pinned at the TOP — the actionable anomalies the user
 *      described: a student who is IN the hostel but NOT attending academics
 *      today ("in hostel, not in class"), and students OUT with no check-in.
 *
 * Data: GET /api/admin/presence (byBranch + byHostelBlock + totals + the
 * named `people` roster + `atRisk` cohorts). Real, never fabricated; the
 * panel degrades to explicit empty/error states.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";
import {
  Users, Building2, Home, LogIn, LogOut, HelpCircle,
  AlertTriangle, ChevronRight, Flag,
} from "lucide-react";

/* ── types mirror /api/admin/presence ─────────────────────────────── */
interface SplitRow {
  key: string;
  label: string;
  inside: number;
  outside: number;
  unknown: number;
  total: number;
}
interface PersonRow {
  id: string;
  name: string;
  unique_id: string | null;
  role: string;
  branch_key: string;
  branch_label: string;
  hostel_block: string | null;
  campus_state: "IN" | "OUT" | "UNKNOWN";
  in_class_today: boolean;
  is_hostel_student: boolean;
}
interface AtRiskFlag {
  id: string;
  name: string;
  unique_id: string | null;
  branch: string;
  hostel_block: string | null;
}
interface BlockCapacity {
  block: string;
  capacity: number;
  occupancy: number;
  available: number;
  rooms: number;
  fill_status: "under" | "at" | "over";
}
interface PresenceResponse {
  success: boolean;
  data: {
    byBranch: SplitRow[];
    byHostelBlock: SplitRow[];
    totals: { inside: number; outside: number; unknown: number; total: number };
    people?: PersonRow[];
    atRisk?: {
      in_hostel_not_in_class: AtRiskFlag[];
      out_no_checkin: AtRiskFlag[];
      counts: { in_hostel_not_in_class: number; out_no_checkin: number };
    };
    /** additive: role-scoped slice + bed capacity + "no place" coverage. */
    scope?: {
      role: string;
      kind: "campus" | "department" | "hostel_block";
      departments?: string[];
      block?: string | null;
    };
    byBlockCapacity?: BlockCapacity[];
    coverage?: {
      unassigned_branch: number;
      day_scholars: number;
      hostel_students: number;
      unconfigured_blocks: string[];
    };
    generated_at: string;
  };
}

/* ── colour language (admin P/L/A: green in / rose out / amber unknown) ── */
const C_IN = "text-emerald-500";
const C_OUT = "text-rose-500";
const C_UNKNOWN = "text-amber-500";
const BG_IN = "bg-emerald-500/15";
const BG_OUT = "bg-rose-500/15";
const BG_UNKNOWN = "bg-amber-500/15";

type Role = "student" | "staff" | "faculty" | "hod" | "all";
type State = "IN" | "OUT" | "UNKNOWN" | "ALL";

function StackedBar({ inside, outside, unknown, total }: { inside: number; outside: number; unknown: number; total: number }) {
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  return (
    <div className="h-2 w-full rounded-full overflow-hidden bg-bg-elevated/40 flex">
      <div style={{ width: `${pct(inside)}%` }} className={BG_IN} title={`${inside} in`} />
      <div style={{ width: `${pct(outside)}%` }} className={BG_OUT} title={`${outside} out`} />
      <div style={{ width: `${pct(unknown)}%` }} className={BG_UNKNOWN} title={`${unknown} unknown`} />
    </div>
  );
}

export function PeoplePresencePanel({ compact = false }: { compact?: boolean }) {
  const { data, loading, error, refresh } = useApiResource<PresenceResponse>("/api/admin/presence", {
    ttlMs: 30_000,
  });
  const user = useAuthStore((s) => s.user);

  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [hostelFilter, setHostelFilter] = useState<string>("ALL");
  const [roleFilter, setRoleFilter] = useState<Role>("all");
  const [stateFilter, setStateFilter] = useState<State>("ALL");

  const payload = data?.data;
  const byBranch = payload?.byBranch ?? [];
  const byHostelBlock = payload?.byHostelBlock ?? [];
  const totals = payload?.totals;
  const people = payload?.people ?? [];
  const atRisk = payload?.atRisk;
  const scope = payload?.scope;
  const byBlockCapacity = useMemo(
    () => payload?.byBlockCapacity ?? [],
    [payload],
  );
  const coverage = payload?.coverage;
  const capacityByKey = useMemo(
    () => new Map(byBlockCapacity.map((c) => [c.block, c])),
    [byBlockCapacity],
  );
  const unconfigured = useMemo(
    () =>
      new Set(
        byHostelBlock
          .filter((b) => b.key !== "day_scholar" && !capacityByKey.has(b.key))
          .map((b) => b.key),
      ),
    [byHostelBlock, capacityByKey],
  );

  // Branch labels (for the filter chips).
  const branchKeys = useMemo(
    () => byBranch.map((b) => b.key).filter((k) => k !== "unassigned"),
    [byBranch],
  );

  // The filtered, clickable roster.
  const roster = useMemo(() => {
    return people.filter((p) => {
      if (branchFilter !== "ALL" && p.branch_key !== branchFilter) return false;
      if (hostelFilter !== "ALL") {
        // "day_scholar" is a synthetic bucket: match people with no hostel block.
        const matchesHostel =
          hostelFilter === "day_scholar" ? !p.hostel_block : p.hostel_block === hostelFilter;
        if (!matchesHostel) return false;
      }
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (stateFilter !== "ALL" && p.campus_state !== stateFilter) return false;
      return true;
    });
  }, [people, branchFilter, hostelFilter, roleFilter, stateFilter]);

  const stateCount = (s: State) => people.filter((p) => p.campus_state === s).length;

  // Deep-link target for a person (per-student record when reachable; else the
  // shared record shell). Principal/VP have a student record route.
  const personHref = (p: PersonRow): string => {
    // Per-student record route — every role that mounts this panel has a
    // student-directory + [id] record page, so link there (the infographic
    // record). Fall back to the generic record shell for non-students.
    //
    // Param convention differs by surface:
    //   • approver detail (principal/vp/hod) keys on the user UUID — the
    //     overview BFF casts it to uuid.
    //   • admin detail (`/api/persons/:uniqueId`) keys on the roll/unique_id.
    if (p.role === "student") {
      if (user?.role === "admin" || user?.role === "sysadmin") {
        const adminUid = p.unique_id ?? p.id;
        return `/admin/students/${encodeURIComponent(adminUid)}`;
      }
      const prefix =
        user?.role === "vice_principal"
          ? "/vice-principal/students"
          : user?.role === "hod"
            ? "/hod/students"
            : "/principal/students";
      return `${prefix}/${encodeURIComponent(p.id)}`;
    }
    return `/record/user/${encodeURIComponent(p.id)}`;
  };

  if (loading && !payload) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-3">
        <div className="h-4 w-40 animate-pulse rounded bg-bg-elevated/60" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded bg-bg-elevated/40" />)}
        </div>
      </div>
    );
  }

  if (error && !payload) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-4 text-sm text-text-muted">
        Could not load campus presence. <button className="underline" onClick={refresh}>Retry</button>
      </div>
    );
  }

  const inHostelNotInClass = atRisk?.in_hostel_not_in_class ?? [];
  const outNoCheckin = atRisk?.out_no_checkin ?? [];
  const atRiskTotal = inHostelNotInClass.length + outNoCheckin.length;

  return (
    <div className="space-y-4">
      {/* ── AT-RISK FLAGS (pinned at the TOP) ── */}
      {atRiskTotal > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-2">
            <Flag className="w-4 h-4 text-amber-500" />
            <span className="text-sm font-semibold text-text-primary">Needs attention · {atRiskTotal}</span>
          </div>
          <div className="space-y-2">
            {inHostelNotInClass.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400 mb-1">
                  In hostel, not in class today · {inHostelNotInClass.length}
                </div>
                <ul className="space-y-1">
                  {inHostelNotInClass.slice(0, compact ? 4 : 8).map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={personHref({ id: f.id, name: f.name, unique_id: f.unique_id, role: "student", branch_key: f.branch, branch_label: f.branch, hostel_block: f.hostel_block, campus_state: "IN", in_class_today: false, is_hostel_student: true } as PersonRow)} className="text-text-primary hover:underline flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {f.name}
                        <ChevronRight className="w-3 h-3 text-text-muted" />
                      </Link>
                      <span className="text-xs text-text-muted shrink-0">{f.branch} · Block {f.hostel_block}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {outNoCheckin.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-rose-500 mb-1">
                  No check-in today · {outNoCheckin.length}
                </div>
                <ul className="space-y-1">
                  {outNoCheckin.slice(0, compact ? 4 : 8).map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={personHref({ id: f.id, name: f.name, unique_id: f.unique_id, role: "student", branch_key: f.branch, branch_label: f.branch, hostel_block: f.hostel_block, campus_state: "OUT", in_class_today: false, is_hostel_student: true } as PersonRow)} className="text-text-primary hover:underline flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {f.name}
                      </Link>
                      <span className="text-xs text-text-muted shrink-0">{f.branch} · Block {f.hostel_block}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── scope + coverage ("does everyone have a place") ── */}
      {(scope?.kind !== "campus" ||
        (coverage &&
          (coverage.unassigned_branch > 0 || coverage.unconfigured_blocks.length > 0))) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {scope?.kind === "department" && (
            <span className="rounded-full border border-border bg-bg-elevated/40 px-2 py-0.5 text-text-muted">
              Your departments: {(scope.departments ?? []).length > 0 ? scope.departments!.join(", ") : "none resolvable"}
            </span>
          )}
          {scope?.kind === "hostel_block" && (
            <span className="rounded-full border border-border bg-bg-elevated/40 px-2 py-0.5 text-text-muted">
              Block {scope.block}
            </span>
          )}
          {coverage && coverage.unassigned_branch > 0 && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-600 dark:text-amber-400">
              {coverage.unassigned_branch} unassigned branch
            </span>
          )}
          {coverage && coverage.unconfigured_blocks.length > 0 && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-600 dark:text-amber-400">
              {coverage.unconfigured_blocks.join(", ")}: no bed capacity configured
            </span>
          )}
          {coverage && coverage.day_scholars > 0 && (
            <span className="rounded-full border border-border bg-bg-elevated/40 px-2 py-0.5 text-text-muted">
              {coverage.day_scholars} day scholars (no block needed)
            </span>
          )}
        </div>
      )}

      {/* ── Grand totals (clickable → state filter) ── */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {([
          ["IN", totals?.inside ?? 0, C_IN, BG_IN, LogIn],
          ["OUT", totals?.outside ?? 0, C_OUT, BG_OUT, LogOut],
          ["Unknown", totals?.unknown ?? 0, C_UNKNOWN, BG_UNKNOWN, HelpCircle],
        ] as const).map(([label, val, text, bg, Icon]) => (
          <button
            key={label}
            onClick={() => setStateFilter(stateFilter === label ? "ALL" : (label as State))}
            className={`rounded-xl border p-2.5 sm:p-3 text-left transition ${bg} ${
              stateFilter === label ? "ring-2 ring-offset-1 ring-action-primary" : "border-border"
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-text-muted"><Icon className="w-3.5 h-3.5" /> {label}</div>
            <div className={`text-xl sm:text-2xl font-bold ${text}`}>{val}</div>
          </button>
        ))}
      </div>

      {/* ── Filters (branch / role / state) ── */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="rounded border border-border bg-bg-elevated px-2 py-1 text-xs"
          aria-label="Filter by branch"
        >
          <option value="ALL">All branches</option>
          {branchKeys.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as Role)}
          className="rounded border border-border bg-bg-elevated px-2 py-1 text-xs"
          aria-label="Filter by role"
        >
          <option value="all">All roles</option>
          <option value="student">Students</option>
          <option value="faculty">Faculty</option>
          <option value="staff">Staff</option>
        </select>
        {stateFilter !== "ALL" ? (
          <button
            onClick={() => setStateFilter("ALL")}
            className="rounded border border-action-primary bg-bg-elevated px-2 py-1 text-xs"
          >
            State: {stateFilter} <span className="text-text-muted">· clear</span>
          </button>
        ) : (
          <span className="rounded border border-border bg-bg-elevated/40 px-2 py-1 text-xs text-text-muted">
            All states
          </span>
        )}
        {hostelFilter !== "ALL" && (
          <button
            onClick={() => setHostelFilter("ALL")}
            className="rounded border border-action-primary bg-bg-elevated px-2 py-1 text-xs"
          >
            Block: {hostelFilter} <span className="text-text-muted">· clear</span>
          </button>
        )}
        <span className="text-text-muted ml-auto">{roster.length} people</span>
      </div>

      {/* ── Branch infographics (clickable → branch filter) ── */}
      {!compact && (
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" /> By branch
          </div>
          <div className="space-y-2">
            {byBranch.map((b) => (
              <button
                key={b.key}
                onClick={() => setBranchFilter(b.key === "unassigned" ? "ALL" : b.key)}
                className={`w-full rounded-lg border p-2.5 text-left transition ${
                  branchFilter === b.key ? "border-action-primary bg-bg-elevated/40" : "border-border bg-bg-elevated/20"
                }`}
              >
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="text-text-primary font-medium">{b.label}</span>
                  <span className="text-xs text-text-muted">
                    <span className={C_IN}>{b.inside} in</span> · <span className={C_OUT}>{b.outside} out</span> · {b.total}
                  </span>
                </div>
                <StackedBar inside={b.inside} outside={b.outside} unknown={b.unknown} total={b.total} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Hostel hierarchy (clickable → hostel filter) ── */}
      {!compact && byHostelBlock.length > 0 && (
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2 flex items-center gap-1">
            <Home className="w-3.5 h-3.5" /> Hostel blocks
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {byHostelBlock.map((b) => (
              <button
                key={b.key}
                onClick={() =>
                  setHostelFilter(hostelFilter === b.key ? "ALL" : b.key)
                }
                className={`rounded-lg border p-2.5 text-left transition ${
                  hostelFilter === b.key
                    ? "border-action-primary bg-bg-elevated/40"
                    : "border-border bg-bg-elevated/20"
                }`}
              >
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-text-primary">{b.label}</span>
                  <span className="text-xs text-text-muted">{b.inside}/{b.total} in</span>
                </div>
                <StackedBar inside={b.inside} outside={b.outside} unknown={b.unknown} total={b.total} />
                {b.key !== "day_scholar" &&
                  (() => {
                    const cap = capacityByKey.get(b.key);
                    if (!cap) {
                      return unconfigured.has(b.key) ? (
                        <div className="mt-1 text-[10px] text-amber-500">
                          no bed capacity configured
                        </div>
                      ) : null;
                    }
                    const over = cap.fill_status === "over";
                    const full = cap.fill_status === "at";
                    return (
                      <div
                        className={`mt-1 text-[10px] ${
                          over ? "text-rose-500" : full ? "text-amber-500" : "text-text-muted"
                        }`}
                      >
                        {cap.occupancy}/{cap.capacity} beds
                        {over
                          ? ` · over capacity by ${cap.occupancy - cap.capacity}`
                          : full
                            ? " · full"
                            : ` · ${cap.available} free`}
                      </div>
                    );
                  })()}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Filtered clickable roster ("who") ── */}
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">
          People {stateFilter !== "ALL" ? `· ${stateFilter}` : ""} {branchFilter !== "ALL" ? `· ${branchFilter}` : ""} {hostelFilter !== "ALL" ? `· ${hostelFilter}` : ""}
        </div>
        {roster.length === 0 ? (
          <p className="text-sm text-text-muted py-3">No people match the current filters.</p>
        ) : (
          <ul className="max-h-60 overflow-y-auto space-y-1">
            {roster.slice(0, 200).map((p) => (
              <li key={p.id}>
                <Link
                  href={personHref(p)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-elevated/20 px-2.5 py-1.5 hover:bg-bg-elevated/40"
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${p.campus_state === "IN" ? "bg-emerald-500" : p.campus_state === "OUT" ? "bg-rose-500" : "bg-amber-500"}`} />
                    <span className="truncate text-sm text-text-primary min-w-0">{p.name}</span>
                    <span className="hidden sm:inline text-[10px] uppercase text-text-muted shrink-0">{p.role}</span>
                    {p.is_hostel_student && <span className="hidden sm:inline text-[10px] text-text-muted shrink-0">· Block {p.hostel_block}</span>}
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-[10px] text-text-muted">
                    {p.in_class_today ? <span className="text-emerald-500">in class</span> : <span className="text-amber-500">no class</span>}
                    <span className={p.campus_state === "IN" ? C_IN : p.campus_state === "OUT" ? C_OUT : C_UNKNOWN}>{p.campus_state}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
