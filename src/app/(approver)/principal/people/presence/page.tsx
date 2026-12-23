"use client";

// /principal/people/presence — the principal's full presence control view.
// Every active campus person, who's in/out right now, and where they last
// entered. Click any person → /record/user/:id for their full profile,
// movement history, shifts, and role context.
//
// Data: /api/admin/people (roster) + /api/principal/operations (presence).
// Filterable by role and presence state.

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { recordHref } from "@/lib/record-access";
import { roleLabel } from "@/lib/role-meta";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceCommandCenter } from "@/components/presence/PresenceCommandCenter";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { LogIn, LogOut, Search, Filter, Users } from "lucide-react";

interface PersonRow {
  id: string;
  fullName: string;
  role?: string;
  status?: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
}

interface OpsResponse {
  presence: { inside: number; outside: number; total: number };
}

const ROLE_OPTIONS = [
  "student", "faculty", "hod", "staff", "worker", "operator",
  "supervisor", "hostel_manager", "deputy_warden", "caretaker",
  "oie", "exam_branch", "exam_superintendent", "mess_incharge",
  "principal", "vice_principal", "admin", "sysadmin",
];

export default function PrincipalPresencePage() {
  const { data: rosterData } = useApiResource<{
    success?: boolean;
    data: PersonRow[];
  }>("/api/persons?limit=500", { ttlMs: 30_000 });
  const { data: opsData } = useApiResource<OpsResponse>("/api/principal/operations", { ttlMs: 30_000 });

  const rawPeople = rosterData?.data ?? [];

  // Presence heuristic: checkedInAt without a matching checkout = on campus.
  const isOnCampus = (p: PersonRow): boolean => {
    if (p.checkedInAt && !p.checkedOutAt) return true;
    if (p.checkedOutAt && !p.checkedInAt) return false;
    return p.status?.toUpperCase() === "IN";
  };
  const lastGate = (p: PersonRow): string | null =>
    p.checkedInAt ? "checked in" : p.checkedOutAt ? "checked out" : null;

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [state, setState] = useState<"all" | "in" | "out">("all");

  const presence = opsData?.presence;

  const filtered = useMemo(() => {
    return rawPeople
      .filter((p) => (role === "all" ? true : p.role === role))
      .filter((p) => {
        if (state === "all") return true;
        const isIn = isOnCampus(p);
        return state === "in" ? isIn : !isIn;
      })
      .filter((p) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return p.fullName.toLowerCase().includes(q) || p.id.includes(q);
      })
      .slice(0, 100);
  }, [rawPeople, role, state, search]);

  const inCount = rawPeople.filter((p) => isOnCampus(p)).length;
  const outCount = rawPeople.length - inCount;

  // Role-wise metrics
  const roleMetrics = useMemo(() => {
    const map = new Map<string, { in: number; out: number; total: number }>();
    for (const p of rawPeople) {
      const r = p.role ?? "unknown";
      const entry = map.get(r) ?? { in: 0, out: 0, total: 0 };
      entry.total += 1;
      if (isOnCampus(p)) entry.in += 1;
      else entry.out += 1;
      map.set(r, entry);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([roleName, counts]) => ({
        role: roleName,
        ...counts,
        pct: counts.total > 0 ? Math.round((counts.in / counts.total) * 100) : 0,
      }));
  }, [rawPeople]);

  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Full presence control — who is on campus right now, and where they last entered."
        why="The data owner needs a live, filterable view of every person's in/out state to act on access, security, and welfare."
        contextLabel="Campus Presence Control"
        statusSummary={
          presence
            ? `${presence.inside} in · ${presence.outside} out · ${presence.total} tracked`
            : `Tracking ${rawPeople.length} people…`
        }
        severity={presence && presence.inside > 0 ? "info" : "ok"}
        primaryAction={{ label: "Attendance", href: "/principal/people/attendance" }}
        secondaryAction={{ label: "Everyone", href: "/principal/people" }}
      />

      <WidgetBoundary name="PresenceControl" title="Presence Control">
        <div className="p-4 space-y-3">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or id…"
                className="rounded-lg border border-border bg-bg-surface pl-7 pr-2 py-1.5 text-xs text-text-primary w-48"
              />
            </div>
            <div className="flex items-center gap-1">
              <Filter className="h-3.5 w-3.5 text-text-muted" />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-xs text-text-primary"
              >
                <option value="all">All roles</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>{roleLabel(r)}</option>
                ))}
              </select>
              <select
                value={state}
                onChange={(e) => setState(e.target.value as "all" | "in" | "out")}
                className="rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-xs text-text-primary"
              >
                <option value="all">Any state</option>
                <option value="in">On campus</option>
                <option value="out">Off campus</option>
              </select>
            </div>
            <span className="ml-auto text-[11px] text-text-muted">{filtered.length} shown</span>
          </div>

          {/* Presence strip */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2">
              <div className="text-lg font-bold tabular-nums text-emerald-500">{inCount}</div>
              <div className="text-[10px] uppercase text-text-muted">On campus</div>
            </div>
            <div className="rounded-lg border border-border bg-bg-elevated/40 p-2">
              <div className="text-lg font-bold tabular-nums text-text-primary">{outCount}</div>
              <div className="text-[10px] uppercase text-text-muted">Off campus</div>
            </div>
            <div className="rounded-lg border border-border bg-bg-elevated/40 p-2">
              <div className="text-lg font-bold tabular-nums text-text-primary">{rawPeople.length}</div>
              <div className="text-[10px] uppercase text-text-muted">Total</div>
            </div>
          </div>

          {/* Role-wise breakdown */}
          {roleMetrics.length > 0 && (
            <div className="rounded-lg border border-border bg-bg-base p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <Users className="size-3.5" />
                Role-wise Presence
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-text-muted">
                      <th className="py-1 pr-2">Role</th>
                      <th className="py-1 pr-2 text-right">On Campus</th>
                      <th className="py-1 pr-2 text-right">Off Campus</th>
                      <th className="py-1 pr-2 text-right">Total</th>
                      <th className="py-1">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {roleMetrics.map((m) => (
                      <tr key={m.role} className="text-text-primary">
                        <td className="py-1.5 pr-2 font-medium">{roleLabel(m.role)}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums text-emerald-500">{m.in}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums text-rose-500">{m.out}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">{m.total}</td>
                        <td className="py-1.5">
                          <div className="flex items-center gap-1.5">
                            <div className="h-1.5 w-16 rounded-full bg-bg-elevated overflow-hidden">
                              <div
                                className={`h-full rounded-full ${m.pct >= 75 ? "bg-emerald-500" : "bg-amber-500"}`}
                                style={{ width: `${m.pct}%` }}
                              />
                            </div>
                            <span className="tabular-nums text-text-muted">{m.pct}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Roster */}
          {rawPeople.length === 0 ? (
            <p className="text-xs text-text-muted py-6 text-center">No people loaded. (Requires an authenticated session + populated users table.)</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No one matches these filters.</p>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filtered.map((p) => {
                const isIn = isOnCampus(p);
                return (
                  <li key={p.id}>
                    <a
                      href={recordHref("user", p.id)}
                      className="flex items-center gap-2 rounded-lg border border-border bg-bg-elevated/40 p-2.5 hover:bg-bg-surface transition-colors"
                    >
                      <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${isIn ? "bg-emerald-500/15 text-emerald-500" : "bg-rose-500/15 text-rose-500"}`}>
                        {isIn ? <LogIn className="h-3.5 w-3.5" /> : <LogOut className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-text-primary">{p.fullName}</div>
                        <div className="truncate text-[10px] text-text-muted">
                          {roleLabel(p.role ?? "")}{lastGate(p) ? ` · ${lastGate(p)}` : ""}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold ${isIn ? "bg-emerald-500/15 text-emerald-500" : "bg-rose-500/15 text-rose-500"}`}>
                        {isIn ? "IN" : "OUT"}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </WidgetBoundary>

      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Backend-derived Presence Command Center</h2>
        <PresenceCommandCenter />
      </section>

      <DrillDownNav links={[
        { href: "/principal", label: "Approvals" },
        { href: "/principal/people", label: "Everyone" },
        { href: "/principal/people/attendance", label: "Attendance" },
        { href: "/principal/operations", label: "Operations" },
      ]} />
    </div>
  );
}
