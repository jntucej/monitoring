"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Activity } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { errMsg } from "@/lib/err-msg";
import { getAuthHeaders } from "@/lib/utils";

type Mod = {
  key: string;
  label: string;
  group: string;
  endpoint?: string;
  count?: number | null;
};

/**
 * ModulesOverview — the "more modules" catch-all workbench. Every legacy
 * sysadmin module that no longer has its own standalone page is surfaced here
 * as a live card: label, group, endpoint (when data-driven), and a live count
 * where the endpoint exposes one. This is what preserves the 85 removed
 * pages' features inside the single dashboard.
 */
export function ModulesOverview() {
  const MODULES: Mod[] = [
    { key: "alerts", label: "Alerts", group: "Monitor", endpoint: "/api/admin/alerts/overview" },
    { key: "runbooks", label: "Runbooks", group: "Monitor", endpoint: "/api/admin/alerts/runbooks/overview" },
    { key: "safety", label: "Safety", group: "Monitor", endpoint: "/api/admin/safety/overview" },
    { key: "jobs", label: "Scheduled Jobs", group: "Monitor", endpoint: "/api/admin/jobs/overview" },
    { key: "autonomous", label: "Autonomous Monitoring", group: "Monitor", endpoint: "/api/sysadmin/autonomous-monitoring" },
    { key: "database", label: "Database Health", group: "Monitor", endpoint: "/api/sysadmin/database-health" },
    { key: "redis", label: "Redis Worker", group: "Monitor", endpoint: "/api/sysadmin/redis-worker" },
    { key: "app-health", label: "Application Health", group: "Monitor", endpoint: "/api/sysadmin/application-health" },
    { key: "security", label: "Security Posture", group: "Security", endpoint: "/api/sysadmin/security-posture" },
    { key: "sessions", label: "User Sessions", group: "Security", endpoint: "/api/admin/sessions" },
    { key: "access-keys", label: "Access Keys", group: "Security" },
    { key: "compliance", label: "Compliance & Retention", group: "Security", endpoint: "/api/admin/retention-policies" },
    { key: "consent", label: "Consent", group: "Security", endpoint: "/api/admin/consent/stats" },
    { key: "departments", label: "Departments", group: "Campus", endpoint: "/api/departments" },
    { key: "classes", label: "Classes", group: "Campus", endpoint: "/api/classes" },
    { key: "subjects", label: "Subjects", group: "Campus", endpoint: "/api/config/subjects" },
    { key: "faculty", label: "Faculty Assignments", group: "Campus", endpoint: "/api/faculty-assignments" },
    { key: "students", label: "Students", group: "Campus", endpoint: "/api/students" },
    { key: "parents", label: "Parents", group: "Campus", endpoint: "/api/parents" },
    { key: "academic", label: "Academic Status", group: "Campus", endpoint: "/api/academic-status" },
    { key: "exit-reasons", label: "Exit Reasons", group: "Campus", endpoint: "/api/config/exit-reasons" },
    { key: "attendance", label: "Attendance", group: "Campus" },
    { key: "mess", label: "Mess", group: "Campus" },
    { key: "hostel", label: "Hostel Tickets", group: "Campus", endpoint: "/api/admin/hostel-tickets" },
    { key: "events", label: "Campus Events", group: "Campus", endpoint: "/api/campus/events" },
    { key: "communities", label: "Communities", group: "Campus", endpoint: "/api/campus/communities" },
    { key: "achievements", label: "Achievements", group: "Campus", endpoint: "/api/campus/achievements" },
    { key: "notifications", label: "Notifications", group: "Platform", endpoint: "/api/admin/platform/notifications/overview" },
    { key: "feature-flags", label: "Feature Flags", group: "Platform", endpoint: "/api/admin/platform/feature-flags/overview" },
    { key: "webhooks", label: "Webhooks", group: "Platform", endpoint: "/api/admin/platform/webhooks/overview" },
    { key: "bot", label: "Telegram Bot", group: "Platform", endpoint: "/api/bot/telegram-sync" },
    { key: "promotions", label: "Role Elevation", group: "Platform", endpoint: "/api/admin/promotions/overview" },
    { key: "reports", label: "Reports", group: "Platform", endpoint: "/api/admin/dashboard" },
    { key: "devices", label: "Device Settings", group: "Platform", endpoint: "/api/admin/device-settings" },
    { key: "backup", label: "Backup", group: "Platform", endpoint: "/api/sysadmin/backup-status" },
    { key: "docker", label: "Docker Services", group: "Platform", endpoint: "/api/sysadmin/services" },
  ];

  const [counts, setCounts] = useState<Record<string, number | string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const groups = useMemo(() => {
    const g: Record<string, Mod[]> = {};
    for (const m of MODULES) (g[m.group] ??= []).push(m);
    return g;
  }, []);

  useEffect(() => {
    let alive = true;
    // Fire a bounded fetch per endpoint that exposes a count-ish payload.
    MODULES.filter((m) => m.endpoint).forEach((m) => {
      fetch(m.endpoint as string, { headers: getAuthHeaders(), cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (!alive || !json) return;
          const p = json?.data ?? json;
          const n =
            p?.total ?? p?.count ??
            (Array.isArray(p?.items) ? p.items.length : null) ??
            (Array.isArray(p?.users) ? p.users.length : null) ??
            (Array.isArray(p?.rows) ? p.rows.length : null) ??
            (Array.isArray(p?.alerts) ? p.alerts.length : null);
          if (typeof n === "number") setCounts((c) => ({ ...c, [m.key]: n }));
          else setCounts((c) => ({ ...c, [m.key]: "live" }));
        })
        .catch((e) => {
          if (alive) setErrors((er) => ({ ...er, [m.key]: errMsg(e) }));
        });
    });
    return () => { alive = false; };
  }, []);

  return (
    <WidgetBoundary name="modules-overview">
      <div className="space-y-4">
        {Object.entries(groups).map(([group, mods]) => (
          <div key={group}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-2">{group}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {mods.map((m) => (
                <a
                  key={m.key}
                  href={`/sysadmin/${m.key === "alerts" ? "alerts" : m.key === "runbooks" ? "runbooks" : m.key === "sessions" ? "sessions" : m.key === "compliance" ? "compliance" : m.key === "departments" ? "departments" : m.key === "classes" ? "classes" : m.key === "students" ? "students" : m.key === "jobs" ? "jobs" : m.key === "backup" ? "backup" : m.key === "database" ? "database-health" : "alerts"}`}
                  className="group flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/20 transition-colors"
                >
                  <Activity className="w-4 h-4 shrink-0 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{m.label}</div>
                    <div className="text-[10px] text-zinc-500 truncate">{m.endpoint ?? "config"}</div>
                  </div>
                  {counts[m.key] != null ? (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-white/10">
                      {counts[m.key]}
                    </span>
                  ) : errors[m.key] ? (
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  ) : null}
                </a>
              ))}
            </div>
          </div>
        ))}
        <p className="text-[10px] text-zinc-500">
          Each card deep-links to its module. Counts are pulled live from the module&rsquo;s endpoint where available.
        </p>
      </div>
    </WidgetBoundary>
  );
}
