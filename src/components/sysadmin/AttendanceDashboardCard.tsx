// src/components/sysadmin/AttendanceDashboardCard.tsx
"use client";

/**
 * Live attendance summary card for the sysadmin dashboard.
 *
 * Reads GET /api/admin/attendance/summary (today, all member types) and
 * renders present / absent / late / excused / pending totals with a
 * link to the full attendance module at /sysadmin/attendance.
 * No mock data: when the API is unreachable the card says so.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Totals {
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
  total: number;
}

interface ByTypeEntry {
  total: number;
  present: number;
  absent: number;
  late: number;
}

export function AttendanceDashboardCard() {
  const [date, setDate] = useState<string | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [byType, setByType] = useState<Record<string, ByTypeEntry>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch("/api/admin/attendance/summary", {
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
    })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success) {
          throw new Error(body?.error?.message ?? body?.message ?? `HTTP ${res.status}`);
        }
        if (cancelled) return;
        setDate(body.data.date);
        setTotals(body.data.totals);
        setByType(body.data.byType);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const todayLabel = date
    ? new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        timeZone: "Asia/Kolkata",
      })
    : "today";

  return (
    <section className="surface-card min-w-0 bg-bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-5 text-action-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-text-primary">
            Campus Attendance — {todayLabel}
          </h2>
        </div>
        <Link
          href="/sysadmin/attendance"
          className="inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:underline"
        >
          Full module <ExternalLink className="size-3" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 p-6 text-sm text-text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading attendance…
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-3 p-4">
          <p className="text-sm text-action-danger">{error}</p>
          <Link
            href="/sysadmin/attendance"
            className="shrink-0 text-xs font-medium text-action-primary hover:underline"
          >
            Open module →
          </Link>
        </div>
      ) : totals ? (
        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-5">
          <StatCell
            label="Present"
            value={totals.present}
            tone="text-action-success"
            icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
          />
          <StatCell
            label="Late"
            value={totals.late}
            tone="text-action-warning"
            icon={<Clock className="size-4" aria-hidden="true" />}
          />
          <StatCell
            label="Absent"
            value={totals.absent}
            tone="text-action-danger"
            icon={<XCircle className="size-4" aria-hidden="true" />}
          />
          <StatCell label="Excused" value={totals.excused} tone="text-action-info" />
          <StatCell label="Pending" value={totals.pending} tone="text-text-muted" />
        </div>
      ) : null}

      {!loading && !error && Object.keys(byType).length > 0 && (
        <div className="border-t border-border px-4 py-2.5">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
            {Object.entries(byType).map(([type, s]) => (
              <span key={type}>
                <span className="font-medium text-text-primary capitalize">{type}</span>{" "}
                {s.present}/{s.total} present
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function StatCell({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: number;
  tone: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="bg-bg-surface p-3 sm:p-4">
      <div className="flex items-center justify-center gap-1.5 sm:justify-start">
        {icon && <span className={tone}>{icon}</span>}
        <p className={cn("text-2xl font-bold tabular-nums", tone)}>{value}</p>
      </div>
      <p className="mt-0.5 text-center text-xs text-text-muted sm:text-left">{label}</p>
    </div>
  );
}
