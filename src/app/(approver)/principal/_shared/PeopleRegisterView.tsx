"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";
import type { Person } from "@/lib/types";
import { SatisfactionOverviewPanel } from "@/components/shared/SatisfactionOverviewPanel";
import { Search, User, GraduationCap, Briefcase } from "lucide-react";

interface PersonsResponse {
  success?: boolean;
  data: Person[];
}

type RoleFilter = "all" | "student" | "faculty" | "staff";

const ROLE_TABS: Array<{ key: RoleFilter; label: string; Icon: typeof User }> = [
  { key: "all", label: "All", Icon: User },
  { key: "student", label: "Students", Icon: GraduationCap },
  { key: "faculty", label: "Faculty", Icon: Briefcase },
  { key: "staff", label: "Staff", Icon: Briefcase },
];

/**
 * PeopleRegisterView — the /principal/people register.
 *
 * Clicking a person navigates to their dedicated record page:
 *   students → /principal/students/[id]
 *   faculty/hod → /admin/faculty/[id]
 * No inline side panel — complex records get a dedicated route.
 */
export function PeopleRegisterView() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { data } = useApiResource<PersonsResponse>(
    user?.id ? `/api/persons?limit=200` : null,
    { enabled: true, ttlMs: 30_000 },
  );
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const openPerson = (p: Person) => {
    const isFaculty = p.role === "faculty" || p.personType === "faculty" || p.role === "hod";
    router.push(isFaculty ? `/admin/faculty/${p.id}` : `/principal/students/${p.id}`);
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

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">People Register</h1>
          <p className="text-xs text-text-muted">
            {people.length} active persons · click any person to open their record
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
          {ROLE_TABS.map(({ key, label, Icon }) => (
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

      {filtered.length === 0 ? (
        <p className="text-xs text-text-muted">
          {people.length === 0
            ? "Person records are currently unavailable."
            : "No people match your filters."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {filtered.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => openPerson(p)}
                className="surface-card w-full p-3 text-left transition-colors hover:bg-bg-elevated"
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
    </div>
  );
}

export default PeopleRegisterView;
