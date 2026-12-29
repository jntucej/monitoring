"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";
import type { Person } from "@/lib/types";
import { CountUp } from "@/components/admin/shared/CountUp";
import { EntityInspector, KVPairs } from "@/components/shared/EntityInspector";
import {
  Users,
  GraduationCap,
  Briefcase,
  Search,
  CheckCircle2,
  ArrowRightLeft,
  Building2,
  ChevronRight,
  Shield,
  MapPin,
  Clock,
} from "lucide-react";

interface PersonsResponse {
  success?: boolean;
  data: Person[];
}

type RoleFilter = "all" | "student" | "faculty" | "staff";
type PresenceFilter = "all" | "in" | "out";

const ROLE_TABS: Array<{ key: RoleFilter; label: string; Icon: typeof Users }> = [
  { key: "all", label: "All", Icon: Users },
  { key: "student", label: "Students", Icon: GraduationCap },
  { key: "faculty", label: "Faculty", Icon: Briefcase },
  { key: "staff", label: "Staff", Icon: Briefcase },
];

function isRole(p: Person, r: RoleFilter): boolean {
  const role = (p.role ?? p.personType ?? "").toLowerCase();
  if (r === "student") return role.includes("student");
  if (r === "faculty") return role === "faculty" || role === "hod" || role === "dean";
  return !role.includes("student") && !role.includes("faculty") && role !== "hod";
}

function isOnCampus(p: Person): boolean {
  if (p.checkedInAt && !p.checkedOutAt) return true;
  if (p.checkedOutAt && !p.checkedInAt) return false;
  return (p.status ?? "").toUpperCase() === "IN";
}

function initialsOf(name: string): string {
  return name
    .replace("Dr. ", "")
    .replace("Prof. ", "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function fmtTime(v?: string | null): string {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

/**
 * PeopleRegisterView — the /principal/people register.
 *
 * Same design philosophy as /admin/faculty (FacultyTracking):
 *   1. Six KPI cards (clickable filters)
 *   2. Role-mix donut + presence split bar
 *   3. Department breakdown cards with progress bars
 *   4. Search + role tabs + presence toggle
 *   5. Data table with live presence states
 *   6. Per-person inspector modal
 * No fabricated data: empty states stay honest.
 */
export function PeopleRegisterView() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { data } = useApiResource<PersonsResponse>(
    user?.id ? `/api/persons?limit=500` : null,
    { enabled: true, ttlMs: 30_000 },
  );

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [presenceFilter, setPresenceFilter] = useState<PresenceFilter>("all");
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [selected, setSelected] = useState<Person | null>(null);

  const people = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);

  const kpi = useMemo(() => {
    const total = people.length;
    const inside = people.filter((p) => isOnCampus(p)).length;
    const outside = total - inside;
    const students = people.filter((p) => isRole(p, "student")).length;
    const faculty = people.filter((p) => isRole(p, "faculty")).length;
    const staff = total - students - faculty;
    const depts = new Set(people.map((p) => p.department ?? "—").filter((d) => d !== "—")).size;
    const flagged = people.filter((p) => p.flagStatus && p.flagStatus !== "NONE").length;
    return { total, inside, outside, students, faculty, staff, depts, flagged };
  }, [people]);

  const deptSummaries = useMemo(() => {
    const map = new Map<string, { total: number; inside: number }>();
    for (const p of people) {
      const d = p.department ?? "Unassigned";
      const e = map.get(d) ?? { total: 0, inside: 0 };
      e.total += 1;
      if (isOnCampus(p)) e.inside += 1;
      map.set(d, e);
    }
    return Array.from(map.entries())
      .map(([department, c]) => ({
        department,
        total: c.total,
        inside: c.inside,
        rate: c.total > 0 ? Math.round((c.inside / c.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [people]);

  const filtered = useMemo(() => {
    let rows = people;
    if (roleFilter !== "all") rows = rows.filter((p) => isRole(p, roleFilter));
    if (presenceFilter !== "all")
      rows = rows.filter((p) => (presenceFilter === "in" ? isOnCampus(p) : !isOnCampus(p)));
    if (selectedDept !== "ALL") rows = rows.filter((p) => (p.department ?? "Unassigned") === selectedDept);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (p) =>
          (p.fullName ?? p.name ?? "").toLowerCase().includes(q) ||
          (p.uniqueId ?? "").toLowerCase().includes(q) ||
          (p.email ?? "").toLowerCase().includes(q),
      );
    }
    return rows;
  }, [people, roleFilter, presenceFilter, selectedDept, search]);

  // Role-mix donut segments (students / faculty / staff)
  const roleMix = useMemo(() => {
    const { total, students, faculty, staff } = kpi;
    if (total === 0) return null;
    const sPct = Math.round((students / total) * 100);
    const fPct = Math.round((faculty / total) * 100);
    const stPct = 100 - sPct - fPct;
    // cumulative angles for SVG stroke-dasharray
    const segs: Array<{ label: string; count: number; pct: number; color: string; start: number }> = [
      { label: "Students", count: students, pct: sPct, color: "var(--color-action-primary)", start: 0 },
      { label: "Faculty", count: faculty, pct: fPct, color: "var(--color-action-success)", start: sPct },
      { label: "Staff", count: staff, pct: stPct, color: "var(--color-action-info)", start: sPct + fPct },
    ];
    return { segs, total };
  }, [kpi]);

  const presenceSplit = useMemo(() => {
    const { total, inside } = kpi;
    if (total === 0) return null;
    return { inPct: Math.round((inside / total) * 100), outPct: 100 - Math.round((inside / total) * 100), total, inside };
  }, [kpi]);

  // Today's check-in time distribution (bucketed by 30-min window, IST)
  const arrivalWindows = useMemo(() => {
    const buckets = [
      { label: "6–7 AM", from: 6, to: 7, count: 0 },
      { label: "7–8 AM", from: 7, to: 8, count: 0 },
      { label: "8–9 AM", from: 8, to: 9, count: 0 },
      { label: "9–10 AM", from: 9, to: 10, count: 0 },
      { label: "10 AM–12 PM", from: 10, to: 12, count: 0 },
      { label: "12–3 PM", from: 12, to: 15, count: 0 },
      { label: "3–6 PM", from: 15, to: 18, count: 0 },
      { label: "Evening", from: 18, to: 23, count: 0 },
    ];
    let withTime = 0;
    for (const p of people) {
      if (!p.checkedInAt) continue;
      const d = new Date(p.checkedInAt);
      if (Number.isNaN(d.getTime())) continue;
      // IST hour
      const h = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(d)
        .find((x) => x.type === "hour")?.value;
      const hour = Number(h ?? 0);
      const b = buckets.find((wb) => hour >= wb.from && hour < wb.to);
      if (b) b.count += 1;
      withTime += 1;
    }
    const max = Math.max(1, ...buckets.map((b) => b.count));
    return { buckets, withTime, max };
  }, [people]);

  // Most recent gate activity (last 8 scans across everyone, newest first)
  const recentActivity = useMemo(() => {
    const events = people
      .filter((p) => p.checkedInAt || p.checkedOutAt)
      .map((p) => ({
        person: p,
        in: p.checkedInAt ? new Date(p.checkedInAt) : null,
        out: p.checkedOutAt ? new Date(p.checkedOutAt) : null,
      }))
      .flatMap((e) => {
        const arr: Array<{ ts: Date; person: Person; kind: "IN" | "OUT"; gate?: string }> = [];
        if (e.in && !Number.isNaN(e.in.getTime()))
          arr.push({ ts: e.in, person: e.person, kind: "IN" as const });
        if (e.out && !Number.isNaN(e.out.getTime()))
          arr.push({ ts: e.out, person: e.person, kind: "OUT" as const });
        return arr;
      })
      .filter((e) => {
        const today = new Date();
        return e.ts.toDateString() === today.toDateString();
      })
      .sort((a, b) => b.ts.getTime() - a.ts.getTime())
      .slice(0, 8);
    return events;
  }, [people]);

  const resetFilters = () => {
    setRoleFilter("all");
    setPresenceFilter("all");
    setSelectedDept("ALL");
    setSearch("");
  };

  return (
    <div className="space-y-5">
      {/* ── 1. KPI strip (clickable filters, like /admin/faculty) ───────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={resetFilters}
          title="Click to show everyone"
          className="surface-card p-4 bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-all space-y-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <Users className="size-3.5 text-action-primary" />
            Total People
          </div>
          <div className="text-2xl font-black text-text-primary">
            <CountUp value={kpi.total} />
          </div>
          <p className="text-xs text-text-muted">{kpi.depts} departments</p>
        </div>

        <div
          onClick={() => { setPresenceFilter("in"); setRoleFilter("all"); }}
          title="Click to show people on campus"
          className="surface-card p-4 bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-all space-y-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <CheckCircle2 className="size-3.5 text-action-success" />
            On Campus
          </div>
          <div className="text-2xl font-black text-action-success">
            <CountUp value={kpi.inside} />
          </div>
          <p className="text-xs text-text-muted">
            {kpi.total > 0 ? Math.round((kpi.inside / kpi.total) * 100) : 0}% of register
          </p>
        </div>

        <div
          onClick={() => { setPresenceFilter("out"); setRoleFilter("all"); }}
          title="Click to show people off site"
          className="surface-card p-4 bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-all space-y-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <ArrowRightLeft className="size-3.5 text-action-warning" />
            Off Site
          </div>
          <div className="text-2xl font-black text-action-warning">
            <CountUp value={kpi.outside} />
          </div>
          <p className="text-xs text-text-muted">Punched out / not on campus</p>
        </div>

        <div
          onClick={() => setRoleFilter("student")}
          title="Click to filter students"
          className="surface-card p-4 bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-all space-y-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <GraduationCap className="size-3.5 text-action-primary" />
            Students
          </div>
          <div className="text-2xl font-black text-text-primary">
            <CountUp value={kpi.students} />
          </div>
          <p className="text-xs text-text-muted">
            {kpi.total > 0 ? Math.round((kpi.students / kpi.total) * 100) : 0}% of register
          </p>
        </div>

        <div
          onClick={() => setRoleFilter("faculty")}
          title="Click to filter faculty / HODs"
          className="surface-card p-4 bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-all space-y-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <Briefcase className="size-3.5 text-action-success" />
            Faculty &amp; HODs
          </div>
          <div className="text-2xl font-black text-text-primary">
            <CountUp value={kpi.faculty} />
          </div>
          <p className="text-xs text-text-muted">Teaching &amp; leadership</p>
        </div>

        <div
          onClick={() => setRoleFilter("staff")}
          title="Click to filter staff / operations"
          className="surface-card p-4 bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-all space-y-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <Building2 className="size-3.5 text-action-info" />
            Staff &amp; Ops
          </div>
          <div className="text-2xl font-black text-text-primary">
            <CountUp value={kpi.staff} />
          </div>
          <p className="text-xs text-text-muted">{kpi.flagged > 0 ? `${kpi.flagged} flagged` : "No flags"}</p>
        </div>
      </div>

      {/* ── 2. Role-mix donut + presence split bar ──────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Role-mix donut */}
        <div className="surface-card p-4 bg-bg-surface space-y-3">
          <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <Users className="size-4 text-action-primary" />
            Role Mix
          </h2>
          {roleMix ? (
            <div className="flex items-center gap-5">
              {/* SVG donut */}
              <div className="relative size-32 shrink-0">
                <svg className="size-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="48" fill="none" stroke="var(--color-bg-elevated)" strokeWidth="14" />
                  {roleMix.segs.map((s, i) => {
                    const circumference = 2 * Math.PI * 48;
                    const dash = (s.pct / 100) * circumference;
                    const offset = -(s.start / 100) * circumference;
                    return (
                      <circle
                        key={i}
                        cx="60" cy="60" r="48"
                        fill="none"
                        stroke={s.color}
                        strokeWidth="14"
                        strokeDasharray={`${dash} ${circumference - dash}`}
                        strokeDashoffset={offset}
                        strokeLinecap="butt"
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-text-primary"><CountUp value={roleMix.total} /></span>
                  <span className="text-[10px] text-text-muted">people</span>
                </div>
              </div>
              {/* Legend */}
              <div className="flex flex-col gap-2.5 flex-1 min-w-0">
                {roleMix.segs.map((s) => (
                  <div key={s.label} className="flex items-center gap-2 text-xs">
                    <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                    <span className="flex-1 text-text-secondary">{s.label}</span>
                    <span className="font-mono font-bold text-text-primary">{s.count}</span>
                    <span className="font-mono text-text-muted w-8 text-right">{s.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-muted">No people to chart.</p>
          )}
        </div>

        {/* Presence split bar */}
        <div className="surface-card p-4 bg-bg-surface space-y-3">
          <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <MapPin className="size-4 text-action-primary" />
            Live Presence Split
          </h2>
          {presenceSplit ? (
            <>
              <div className="flex h-4 rounded-full overflow-hidden border border-border/40">
                <div
                  className="bg-action-success transition-all"
                  style={{ width: `${presenceSplit.inPct}%` }}
                  title={`${presenceSplit.inside} on campus`}
                />
                <div
                  className="bg-bg-elevated transition-all flex-1"
                  title={`${presenceSplit.total - presenceSplit.inside} off site`}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="text-center">
                  <div className="text-lg font-black text-action-success">
                    <CountUp value={presenceSplit.inPct} />%
                  </div>
                  <p className="text-[10px] text-text-muted">On campus now</p>
                </div>
                <div className="text-center">
                  <div className="text-lg font-black text-text-muted">
                    <CountUp value={presenceSplit.total - presenceSplit.inside} />
                  </div>
                  <p className="text-[10px] text-text-muted">Off site</p>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-text-muted">No presence data yet.</p>
          )}
        </div>
      </div>

      {/* ── 3. Department breakdown ─────────────────────────────────────── */}
      <div className="surface-card p-4 bg-bg-surface space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <Building2 className="size-4 text-action-primary" />
            Departmental Presence
          </h2>
          <span className="text-xs font-mono text-text-muted">
            {deptSummaries.length} departments
          </span>
        </div>
        {deptSummaries.length === 0 ? (
          <p className="text-xs text-text-muted">No department data available.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {deptSummaries.map((d) => (
              <div
                key={d.department}
                onClick={() => setSelectedDept(selectedDept === d.department ? "ALL" : d.department)}
                className={`p-3 rounded-lg cursor-pointer transition ${
                  selectedDept === d.department
                    ? "bg-action-primary/10 border border-action-primary/40"
                    : "border border-border/40 hover:bg-bg-elevated"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-text-primary">
                  <span className="truncate">{d.department}</span>
                  <span className="font-mono text-text-muted">{d.inside}/{d.total} in</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-bg-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full bg-action-primary transition-all"
                    style={{ width: `${d.rate}%` }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-text-muted">{d.rate}% on campus</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 4. Arrival distribution + recent gate activity (side by side) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Arrival time distribution */}
        <div className="surface-card p-4 bg-bg-surface space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Clock className="size-4 text-action-primary" />
              Today&apos;s Arrivals by Time
            </h2>
            <span className="text-xs font-mono text-text-muted">
              {arrivalWindows.withTime} check-ins
            </span>
          </div>
          {arrivalWindows.withTime === 0 ? (
            <p className="text-xs text-text-muted">No check-in times recorded today yet.</p>
          ) : (
            <div className="space-y-2">
              {arrivalWindows.buckets.map((b) => {
                const pct = b.count > 0 ? Math.round((b.count / arrivalWindows.max) * 100) : 0;
                const isPeak = b.count === arrivalWindows.max && b.count > 0;
                return (
                  <div key={b.label} className="flex items-center gap-2 text-xs">
                    <span className="w-16 shrink-0 text-text-muted">{b.label}</span>
                    <div className="flex-1 h-2 rounded-full bg-bg-elevated overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isPeak ? "bg-action-success" : "bg-action-primary/70"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className={`w-6 shrink-0 text-right font-mono ${isPeak ? "text-action-success font-bold" : "text-text-muted"}`}>
                      {b.count}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent gate activity */}
        <div className="surface-card p-4 bg-bg-surface space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <CheckCircle2 className="size-4 text-action-primary" />
              Latest Gate Scans
            </h2>
            <span className="text-xs font-mono text-text-muted">today</span>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-xs text-text-muted">No gate scans recorded today yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {recentActivity.map((e, i) => (
                <li key={i} className="flex items-center gap-2 text-xs">
                  <span
                    className={`size-2 rounded-full shrink-0 ${e.kind === "IN" ? "bg-action-success" : "bg-action-warning"}`}
                  />
                  <span className="font-bold text-text-primary truncate flex-1">
                    {e.person.fullName || e.person.name}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                    e.kind === "IN" ? "bg-action-success/10 text-action-success" : "bg-action-warning/10 text-action-warning"
                  }`}>
                    {e.kind === "IN" ? "IN" : "OUT"}
                  </span>
                  <span className="font-mono text-text-muted shrink-0">
                    {e.ts.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ── 5. Search + filters ─────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, or email…"
            className="surface-card w-full py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary/40"
          />
        </div>
        <div className="flex gap-1 rounded-lg border border-border bg-bg-surface p-0.5">
          {ROLE_TABS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                roleFilter === key
                  ? "bg-bg-elevated text-text-primary"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              <Icon className="size-3" />
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-1 rounded-lg border border-border bg-bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setPresenceFilter("all")}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
              presenceFilter === "all" ? "bg-bg-elevated text-text-primary" : "text-text-muted hover:text-text-secondary"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setPresenceFilter("in")}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
              presenceFilter === "in" ? "bg-bg-elevated text-action-success" : "text-text-muted hover:text-text-secondary"
            }`}
          >
            On Campus
          </button>
          <button
            type="button"
            onClick={() => setPresenceFilter("out")}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
              presenceFilter === "out" ? "bg-bg-elevated text-action-warning" : "text-text-muted hover:text-text-secondary"
            }`}
          >
            Off Site
          </button>
        </div>
      </div>

      {/* ── 5. Register table ─────────────────────────────────────────── */}
      {filtered.length === 0 ? (
        <p className="text-xs text-text-muted">
          {people.length === 0 ? "Person records are currently unavailable." : "No people match your filters."}
        </p>
      ) : (
        <div className="surface-card overflow-x-auto bg-bg-surface">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border text-xs text-text-muted">
                <th className="py-2.5 px-3">Person</th>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3">Presence</th>
                <th className="py-2.5 px-3">Last Gate</th>
                <th className="py-2.5 px-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {filtered.slice(0, 120).map((p) => {
                const inCampus = isOnCampus(p);
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className="hover:bg-bg-elevated cursor-pointer transition group"
                  >
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="relative shrink-0">
                          <div className="size-7 rounded-md bg-action-primary/10 border border-action-primary/30 flex items-center justify-center font-bold text-action-primary text-xs overflow-hidden">
                            {p.photoUrl ? (
                              <img src={p.photoUrl} alt="" className="size-full object-cover" />
                            ) : (
                              initialsOf(p.fullName || p.name || "?")
                            )}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-bg-surface ${
                              inCampus ? "bg-action-success" : "bg-bg-elevated"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-text-primary group-hover:text-action-primary truncate">
                            {p.fullName || p.name}
                          </div>
                          <div className="text-text-muted truncate">
                            {String(p.role ?? p.personType).replace(/_/g, " ")}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-action-primary">{p.uniqueId}</td>
                    <td className="py-3 px-3 text-text-primary">{p.department ?? "—"}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          inCampus
                            ? "bg-action-success/10 text-action-success"
                            : "bg-bg-elevated text-text-muted"
                        }`}
                      >
                        {inCampus ? "ON CAMPUS" : "OFF SITE"}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-text-muted">
                      {p.checkedInAt || p.checkedOutAt ? fmtTime(p.checkedInAt ?? p.checkedOutAt) : "—"}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="inline-flex items-center gap-1 text-text-muted group-hover:text-action-primary">
                        View <ChevronRight className="size-3.5" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length > 120 && (
            <p className="px-3 py-2 text-xs text-text-muted">
              Showing 120 of {filtered.length} — refine filters to narrow the list.
            </p>
          )}
        </div>
      )}

      {/* ── 6. Per-person inspector (same modal philosophy as /admin/faculty) */}
      {selected && (() => {
          const isFaculty = isRole(selected, "faculty");
          const isStudent = selected.personType === "student" || isRole(selected, "student");
          const detailHref = isFaculty
            ? `/admin/faculty/${selected.id}`
            : isStudent
              ? `/principal/students/${selected.id}`
              : undefined;
          return (
        <EntityInspector
          inspection={{
            kind: "person",
            title: selected.fullName || selected.name || "Person",
            subtitle: selected.uniqueId,
            status: (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  isOnCampus(selected)
                    ? "bg-action-success/10 text-action-success"
                    : "bg-bg-elevated text-text-muted"
                }`}
              >
                {isOnCampus(selected) ? "On campus" : "Off site"}
              </span>
            ),
            detailHref,
            detailLabel: detailHref ? (isFaculty ? "Full faculty record" : "Full student record") : undefined,
            sections: [
              {
                title: "Overview",
                content: (
                  <KVPairs
                    items={[
                      { label: "Role", value: String(selected.role ?? selected.personType ?? "—").replace(/_/g, " ") },
                      { label: "Department", value: selected.department ?? "—" },
                      { label: "Status", value: selected.status ?? "—" },
                      ...(selected.email ? [{ label: "Email", value: selected.email }] : []),
                      ...(selected.phone ? [{ label: "Phone", value: selected.phone }] : []),
                    ]}
                  />
                ),
              },
              {
                title: "Today's presence",
                content: (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="surface-card p-3 bg-bg-surface space-y-1">
                        <span className="text-xs text-text-muted flex items-center gap-1">
                          <Clock className="size-3.5 text-action-primary" /> Checked in
                        </span>
                        <div className="text-sm font-bold text-text-primary">{fmtTime(selected.checkedInAt)}</div>
                      </div>
                      <div className="surface-card p-3 bg-bg-surface space-y-1">
                        <span className="text-xs text-text-muted flex items-center gap-1">
                          <ArrowRightLeft className="size-3.5 text-action-warning" /> Checked out
                        </span>
                        <div className="text-sm font-bold text-text-primary">{fmtTime(selected.checkedOutAt)}</div>
                      </div>
                    </div>
                    {selected.hostelBlock && (
                      <p className="text-xs text-text-muted flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-action-primary" /> Hostel block {selected.hostelBlock}
                        {selected.roomNumber ? ` · Room ${selected.roomNumber}` : ""}
                      </p>
                    )}
                    {selected.flagStatus && selected.flagStatus !== "NONE" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-action-danger/10 px-2.5 py-1 text-xs font-bold text-action-danger">
                        <Shield className="size-3.5" /> Flagged: {selected.flagStatus}
                      </span>
                    )}
                  </div>
                ),
              },
            ],
          }}
          onClose={() => {
            setSelected(null);
            if (detailHref) router.push(detailHref);
          }}
        />
          );
        })()}
    </div>
  );
}

export default PeopleRegisterView;
