"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";
import { useRoleContext } from "@/hooks/useRoleContext";
import { EntityInspector } from "@/components/shared/EntityInspector";
import {
  buildPersonInspection,
  type RoleGate,
} from "./entityInspectionModels";
import type { Person } from "@/lib/types";
import { CommandPivotDrawer, type CommandPivotTarget } from "@/components/nav/level3/CommandPivotDrawer";
import { SatisfactionOverviewPanel } from "@/components/shared/SatisfactionOverviewPanel";
import { Search, User, GraduationCap, Briefcase } from "lucide-react";

interface PersonsResponse {
  success?: boolean;
  data: Person[];
}

type RoleFilter = "all" | "student" | "faculty" | "staff";

/**
 * PeopleRegisterView — the /principal/people register.
 *
 * P8: clicking a person now opens a full overview page inline (not just the
 * side panel) with a dedicated overview section above the inspector.
 */
export function PeopleRegisterView({ personParam }: { personParam: string | null }) {
  const user = useAuthStore((s) => s.user);
  const role = useRoleContext();
  const gate: RoleGate = {
    isPrincipal: role.isPrincipal,
    isFaculty: role.isFaculty,
    role: role.role ?? null,
  };

  const { data } = useApiResource<PersonsResponse>(
    user?.id ? `/api/persons?limit=200` : null,
    { enabled: true, ttlMs: 30_000 }
  );
  const [active, setActive] = useState<Person | null>(null);
  const [pivot, setPivot] = useState<CommandPivotTarget | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const openPerson = (p: Person) => {
    setActive(p);
    setPivot({
      kind: p.role === "faculty" || p.personType === "faculty" ? "faculty" : "student",
      id: p.id,
      title: p.fullName || p.name || p.uniqueId,
      subtitle: `${p.uniqueId} · ${p.role ?? p.personType}`,
      fullRoute: p.role === "faculty" || p.personType === "faculty"
        ? `/admin/faculty/${p.id}`
        : `/principal/students/${p.id}`,
      relatedLinks: [
        { label: "People", href: "/principal/people" },
        { label: "Gates", href: "/principal/operations/gates" },
        { label: "Incidents", href: "/principal/operations/incidents" },
        { label: "Hostel", href: "/principal/operations/hostel" },
        { label: "Approvals", href: "/principal/approvals" },
        { label: "Cases", href: "/principal/cases" },
      ],
    });
  };

  const closePerson = () => {
    setActive(null);
    setPivot(null);
  };

  const people = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);

  const filtered = useMemo(() => {
    let rows = people;
    if (roleFilter !== "all") {
      rows = rows.filter((p) => {
        const r = (p.role ?? p.personType ?? "").toLowerCase();
        if (roleFilter === "student") return r === "student";
        if (roleFilter === "faculty") return r === "faculty" || r === "hod";
        return !r.includes("student") && !r.includes("faculty") && r !== "hod";
      });
    }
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
  }, [people, roleFilter, search]);

  const target = personParam ? people.find((p) => p.id === personParam || p.uniqueId === personParam) : null;
  useEffect(() => {
    if (target) openPerson(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personParam]);

  const inspection = active
    ? buildPersonInspection(active, gate)
    : null;

  const roleTabs: Array<{ key: RoleFilter; label: string; Icon: typeof User }> = [
    { key: "all", label: "All", Icon: User },
    { key: "student", label: "Students", Icon: GraduationCap },
    { key: "faculty", label: "Faculty", Icon: Briefcase },
    { key: "staff", label: "Staff", Icon: Briefcase },
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">People Register</h1>
          <p className="text-xs text-text-muted">
            {people.length} active persons · click any person to see their full overview
          </p>
        </div>
        <Link
          href="/principal/people/assignment-tree"
          className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-action-primary hover:bg-bg-elevated"
        >
          Assignment Tree &rarr;
        </Link>
      </header>

      <SatisfactionOverviewPanel
        onCampusCount={people.filter((p) => (p as { isOnCampus?: boolean }).isOnCampus).length}
        totalPeopleCount={people.length}
      />

      {/* Search + role filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, or email…"
            className="w-full rounded-lg border border-border bg-bg-elevated py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-action-primary focus:outline-none"
          />
        </div>
        <div className="flex gap-1 rounded-lg border border-border bg-bg-surface p-0.5">
          {roleTabs.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setRoleFilter(key)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                roleFilter === key
                  ? "bg-bg-elevated text-text-primary shadow-sm"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              <Icon className="size-3" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* P8: Person overview page (shown above the list when a person is selected) */}
      {active && (
        <div className="rounded-xl border border-action-primary/30 bg-bg-surface p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-action-primary/10 text-xs font-bold text-action-primary">
                  {(active.fullName ?? active.name ?? "?").charAt(0).toUpperCase()}
                </span>
                <div>
                  <p className="text-sm font-semibold text-text-primary">{active.fullName || active.name}</p>
                  <p className="text-xs text-text-muted font-mono">{active.uniqueId} · {active.role ?? active.personType}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={active.role === "faculty" || active.personType === "faculty"
                  ? `/admin/faculty/${active.id}`
                  : `/principal/students/${active.id}`}
                className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                Open full record &rarr;
              </Link>
              <button
                type="button"
                onClick={closePerson}
                className="rounded-lg border border-border px-3 py-1.5 text-xs text-text-muted hover:bg-bg-elevated"
              >
                Close
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg bg-bg-elevated p-2">
              <p className="text-text-muted">Email</p>
              <p className="mt-0.5 truncate font-medium text-text-primary">{active.email ?? "—"}</p>
            </div>
            <div className="rounded-lg bg-bg-elevated p-2">
              <p className="text-text-muted">Phone</p>
              <p className="mt-0.5 font-medium text-text-primary">{active.phone ?? "—"}</p>
            </div>
            <div className="rounded-lg bg-bg-elevated p-2">
              <p className="text-text-muted">Status</p>
              <p className={`mt-0.5 font-medium ${(active as { status?: string }).status?.toLowerCase() === "active" ? "text-emerald-500" : "text-amber-500"}`}>
                {(active as { status?: string }).status ?? "—"}
              </p>
            </div>
            <div className="rounded-lg bg-bg-elevated p-2">
              <p className="text-text-muted">Department</p>
              <p className="mt-0.5 font-medium text-text-primary">{(active as { department?: string }).department ?? "—"}</p>
            </div>
          </div>
          {pivot && <CommandPivotDrawer target={pivot} onClose={() => setPivot(null)} />}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-xs text-text-muted">
          {people.length === 0 ? "Person records are currently unavailable." : "No people match your filters."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {filtered.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => openPerson(p)}
                className={`surface-card w-full p-3 text-left transition-colors ${
                  active?.id === p.id ? "border border-action-primary bg-action-primary/5" : "hover:bg-bg-elevated"
                }`}
              >
                <p className="text-sm font-medium text-text-primary truncate">
                  {p.fullName || p.name}
                </p>
                <p className="text-xs text-text-muted font-mono truncate">
                  {p.uniqueId} · {p.role ?? p.personType}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Side inspector (supplements the overview above) */}
      <EntityInspector inspection={inspection} onClose={closePerson} />
    </div>
  );
}

export default PeopleRegisterView;
