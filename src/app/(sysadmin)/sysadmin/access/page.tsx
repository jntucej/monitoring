"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";


import { useEffect, useState } from "react";
import Link from "next/link";
import { UserCheck, Lock, Users, ArrowUpRight } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

type Sessions = Array<{ id: string; userId: string; email: string; role: string; device: string | null; ip: string | null; expiresAt: string }>;
type RoleCount = { code: string; count: number };

export default function AccessHubPage() {
  const [sessions, setSessions] = useState<Sessions | null>(null);
  const [roleCounts, setRoleCounts] = useState<RoleCount[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/sessions", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive) return;
        const d = j?.data ?? j;
        setSessions(Array.isArray(d) ? d : []);
      })
      .catch(() => alive && setSessions([]));

    fetch("/api/roles-graph", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive) return;
        const d = j?.data ?? j;
        const uc = (d?.user_counts ?? {}) as Record<string, number>;
        setRoleCounts(Object.entries(uc).map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count));
      })
      .catch(() => {});

    return () => { alive = false; };
  }, []);

  const totalSessions = sessions?.length ?? 0;
  const totalUsers = roleCounts?.reduce((sum, r) => sum + r.count, 0) ?? 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Identity & Access Governance"
        purpose="Central administrative routing hub for role-based access control, privilege escalations, and active session revocations."
        statusSummary={`${totalSessions} active sessions · ${totalUsers} users across ${roleCounts?.length ?? 0} roles`}
        why="Access governance controls user privileges, prevents privilege creep, and protects institutional data through strict role boundaries."
        primaryAction={{ label: "Manage Roles", href: "/sysadmin/roles" }}
        secondaryAction={{ label: "Active Sessions", href: "/sysadmin/sessions" }}
      />
      <div>
        <p className="text-2xl font-bold tracking-tight text-text-primary">Access & Identity Governance</p>
        <p className="text-sm text-text-secondary mt-1">
          Manage roles, live session terminations, and role promotions.
        </p>
      </div>

      {/* Live KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Active Sessions</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-text-primary">{totalSessions}</div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Total Users</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-text-primary">{totalUsers}</div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Roles</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-text-primary">{roleCounts?.length ?? 0}</div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Top Role</div>
          <div className="mt-1 truncate text-sm font-semibold text-text-primary">
            {roleCounts?.[0] ? roleCounts[0].code : "—"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/sysadmin/roles"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-44"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-blue-500/10 text-action-primary">
              <UserCheck className="w-6 h-6" />
            </div>
            <ArrowUpRight className="w-5 h-5 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-base text-text-primary">Role & Permission Matrix</h3>
            <p className="text-xs text-text-secondary mt-1">
              Configure fine-grained access control across sysadmin, admin, principal, operator, faculty, and student roles.
            </p>
          </div>
        </Link>

        <Link
          href="/sysadmin/sessions"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-44"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-amber-500/10 text-action-warning">
              <Lock className="w-6 h-6" />
            </div>
            <ArrowUpRight className="w-5 h-5 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-base text-text-primary">Active Sessions Monitor</h3>
            <p className="text-xs text-text-secondary mt-1">
              Inspect active bearer tokens, device metadata, IPs, and trigger instant 1-click global revocation.
            </p>
          </div>
        </Link>

        <Link
          href="/sysadmin/promotions"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-44"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-emerald-500/10 text-action-success">
              <Users className="w-6 h-6" />
            </div>
            <ArrowUpRight className="w-5 h-5 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-base text-text-primary">Academic Batch Promotions</h3>
            <p className="text-xs text-text-secondary mt-1">
              Execute semester & year-level cohort promotions, graduate archiving, and section updates in bulk.
            </p>
          </div>
        </Link>
      </div>      <DrillDownNav links={ [
  { href: "/sysadmin", label: "Home" },
  { href: "/sysadmin/center", label: "Center" },
  { href: "/sysadmin/infrastructure", label: "Infrastructure" },
  { href: "/sysadmin/security", label: "Security" },
  { href: "/sysadmin/gates", label: "Gates" },
  { href: "/sysadmin/settings", label: "Settings" },
] } />

    </div>
  );
}
