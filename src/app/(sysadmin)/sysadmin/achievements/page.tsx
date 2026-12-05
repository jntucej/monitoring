"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import {
  Trophy, Star,
} from "lucide-react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface AchievementDef {
  code: string;
  title: string;
  description: string | null;
  icon: string | null;
  tier: string | null;
  earnedAt?: string;
  earned?: boolean;
}

/**
 * Sysadmin Achievements — achievement definitions + earned counts.
 * Backend: /api/campus/achievements (open GET).
 */
function SysadminAchievementsInner() {
  const [earned, setEarned] = useState<AchievementDef[]>([]);
  const [available, setAvailable] = useState<AchievementDef[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/campus/achievements", { headers: getAuthHeaders() });
      const body = await res.json();
      setEarned((body?.data?.earned ?? []) as AchievementDef[]);
      setAvailable((body?.data?.available ?? []) as AchievementDef[]);
    } catch (e) {
      console.error("achievements", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  const unearned = available.filter((a) => !a.earned);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Campus Achievement System"
        purpose="Configure gamified campus milestones, monitor student milestone completions, and manage badge tier allocations."
        statusSummary={`${earned.length} unlocked achievements and ${unearned.length} available tier badges configured in the campus engagement registry.`}
        why="Student achievements incentivize campus participation, verified attendance milestones, and positive student community engagement."
        primaryAction={{ label: "SysAdmin Overview", href: "/sysadmin" }}
        secondaryAction={{ label: "Communities", href: "/sysadmin/communities" }}
      />
      <PageHeader
        title="Achievements"
        subtitle={`${earned.length} earned · ${unearned.length} available`}
        onRefresh={load}
      />

      <WidgetBoundary title="Earned">
        <div className="glass-card">
          {earned.length === 0 ? (
            <EmptyState
              icon={<Trophy className="w-6 h-6" />}
              title="No achievements earned"
              description="Earned achievements appear here once awarded."
            />
          ) : (
            <div className="divide-y divide-border">
              {earned.map((a) => (
                <div key={a.code} className="p-3 flex items-center gap-3">
                  <div className="size-6 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
                    <span className="text-lg">{a.icon || "🏆"}</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-text-primary">{a.title}</p>
                    <p className="text-xs text-text-muted">{a.description}</p>
                  </div>
                  {a.earnedAt && (
                    <span className="text-xs text-text-muted shrink-0">
                      {new Date(a.earnedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>

      <WidgetBoundary title="Available">
        <div className="glass-card">
          {unearned.length === 0 ? (
            <EmptyState icon={<Star className="w-6 h-6" />} title="All achievements earned" />
          ) : (
            <div className="divide-y divide-border">
              {unearned.map((a) => (
                <div key={a.code} className="p-3 flex items-center gap-3 opacity-70">
                  <div className="size-6 rounded-xl bg-bg-elevated flex items-center justify-center shrink-0">
                    <span className="text-lg">{a.icon || "⭐"}</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-text-secondary">{a.title}</p>
                    <p className="text-xs text-text-muted">{a.description}</p>
                  </div>
                  {a.tier && (
                    <span className="surface-card px-2 py-0.5 text-xs bg-bg-elevated text-text-muted shrink-0">{a.tier}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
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

export default function SysadminAchievementsPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <SysadminAchievementsInner />
    </AuthGuard>
  );
}
