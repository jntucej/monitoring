"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface EventRow {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  location: string | null;
  startsAt: string | null;
  endsAt: string | null;
  capacity: number | null;
  registrations: number;
}

/**
 * Admin Campus Events — upcoming campus events + registration counts.
 * Backend: /api/campus/events (open GET).
 */
function AdminEventsInner() {
  const [rows, setRows] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/campus/events", { headers: getAuthHeaders() });
      const body = await res.json();
      const raw = body?.data ?? body;
      const rows = Array.isArray(raw) ? raw : (raw?.events ?? []);
      setRows(rows as EventRow[]);
    } catch (e) {
      console.error("events", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Upcoming campus events and registration volume"
        why="Event pass overrides and curfew exceptions are generated from the data on this page."
        contextLabel="Upcoming campus events and registration volume"
        statusSummary="Review current upcoming campus events and registration volume state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="Campus Events"
        subtitle="Upcoming campus events and registration volume"
        onRefresh={load}
      />

      <WidgetBoundary title="Events">
        <div className="glass-card">
          {rows.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="w-6 h-6" />}
              title="No events scheduled"
              description="Campus events appear here once they are published."
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((r) => (
                <div key={r.id} className="p-4 flex items-start gap-3">
                  <div className="size-6 rounded-xl bg-bg-elevated flex items-center justify-center text-text-secondary shrink-0">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-text-primary">
                        <Link href={`/campus/events/${encodeURIComponent(r.id)}`} className="hover:text-action-primary hover:underline">
                          {r.title}
                        </Link>
                      </p>
                      {r.category && (
                        <span className="surface-card px-2 py-0.5 text-xs bg-action-primary/10 text-action-primary">{r.category}</span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">
                      {r.location ? `${r.location} · ` : ""}
                      {r.startsAt ? new Date(r.startsAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                    </p>
                    {r.description && <p className="text-xs text-text-secondary mt-1.5 line-clamp-2">{r.description}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-text-muted">{r.registrations}/{r.capacity ?? "∞"} registered</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

export default function AdminEventsPage() {
  return (
    
      <AdminEventsInner />
    
    

  );
}
