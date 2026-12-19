"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Clock3, MapPin, CheckCircle2 } from "lucide-react";
import { usePolling } from "@/hooks/usePolling";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface NextAssignment {
  status: string;
  notes: string | null;
  post_code: string;
  post_name: string;
  post_kind: string;
  shift_date: string | null;
  starts_at: string | null;
  ends_at: string | null;
  shift_status: string | null;
  template_name: string | null;
  source?: "assigned" | "auto_default" | string;
}

interface UpcomingRow {
  id: string;
  status: string;
  post_code: string;
  post_name: string;
  post_kind: string;
  shift_date: string;
  starts_at: string;
  ends_at: string;
  shift_status: string;
}

interface RecurrentRow {
  weekday: number;
  weekday_label: string;
  start_time: string;
  end_time: string;
  role_label: string | null;
  enabled: boolean;
  location_name: string | null;
}

interface RecentRow {
  day: string;
  check_in: string | null;
  check_out: string | null;
  scans: number;
  gates: number;
}

interface DefaultPost {
  id: string;
  post_code: string;
  post_name: string;
  post_kind: string;
  location_name: string | null;
  location_id: string | null;
  source: string;
}

interface MySchedule {
  default_post: DefaultPost | null;
  next_assignment: NextAssignment | null;
  upcoming: UpcomingRow[];
  recurrent: RecurrentRow[];
  recent: RecentRow[];
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDay(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function MySchedulePanel() {
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<MySchedule | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/operator/my-schedule", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      if (!r.ok) return; // 401/403: leave last state, don't spam.
      const j = await r.json();
      if (j?.success) setData(j.data);
    } catch {
      /* offline / network: keep last known state */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  usePolling(load, { intervalMs: 60_000, enabled: !!user });

  return (
      <div className="surface-card min-w-0 space-y-4 bg-bg-surface p-4 sm:p-5">
        {loading && !data ? (
          <div className="h-24 animate-pulse rounded bg-bg-elevated/20" />
        ) : !data ? (
          <p className="text-sm text-text-muted py-4 text-center">
            Schedule unavailable right now. Check your connection and retry.
          </p>
        ) : (
          <div className="space-y-4">
            {/* ── Next post allocation ── */}
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">Next post</h3>
              {data.next_assignment ? (
                <div
                  className={`rounded-lg border p-3 flex items-start gap-3 ${
                    data.next_assignment.source === "auto_default"
                      ? "border-action-info/30 bg-action-info/10"
                      : "border-action-success/30 bg-action-success/10"
                  }`}
                >
                  <MapPin className={`mt-0.5 size-4 shrink-0 ${data.next_assignment.source === "auto_default" ? "text-action-info" : "text-action-success"}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-text-primary flex items-center gap-2 flex-wrap">
                      {data.next_assignment.post_name}{" "}
                      <span className="text-text-muted font-normal">({data.next_assignment.post_code})</span>
                      {data.next_assignment.source === "auto_default" && (
                        <span className="rounded bg-action-info/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-action-info">
                          Auto-allocated · default post
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {data.next_assignment.source === "auto_default" ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="w-3 h-3" />
                          Not yet posted to a shift — you will stand this post when a shift is scheduled
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3 h-3" />
                            {fmtDay(data.next_assignment.shift_date)} · {fmtTime(data.next_assignment.starts_at)}–{fmtTime(data.next_assignment.ends_at)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="w-3 h-3" />
                            {data.next_assignment.status}
                          </span>
                        </>
                      )}
                    </div>
                    {data.next_assignment.notes && (
                      <p className="text-xs text-text-muted mt-1">{data.next_assignment.notes}</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-text-muted py-2">No post assigned yet. Your next published shift will appear here.</p>
              )}
            </section>

            {/* ── Upcoming shifts ── */}
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">Upcoming shifts</h3>
              {data.upcoming.length === 0 ? (
                <p className="text-sm text-text-muted py-2">Nothing scheduled ahead.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.upcoming.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-text-primary">{u.post_name} <span className="text-text-muted">({u.post_code})</span></span>
                      <span className="text-xs text-text-muted shrink-0">{fmtDay(u.shift_date)} · {fmtTime(u.starts_at)}–{fmtTime(u.ends_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* ── Recurrent working hours ── */}
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">Regular working hours</h3>
              {data.recurrent.length === 0 ? (
                <p className="text-sm text-text-muted py-2">No recurring shift pattern set. Ask your supervisor to assign your default weekly hours.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.recurrent.map((r, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-text-primary">
                        {r.weekday_label}
                        {r.role_label ? <span className="text-text-muted"> · {r.role_label}</span> : null}
                      </span>
                      <span className="text-xs text-text-muted shrink-0">{r.start_time}–{r.end_time}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* ── Recent history ── */}
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">Recent shifts</h3>
              {data.recent.length === 0 ? (
                <p className="text-sm text-text-muted py-2">No recent shift days recorded.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.recent.map((r) => (
                    <li key={r.day} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-text-primary">{fmtDay(r.day)}</span>
                      <span className="text-xs text-text-muted shrink-0">
                        <CheckCircle2 className="w-3 h-3 inline mr-1 text-action-success" />
                        {fmtTime(r.check_in)}–{fmtTime(r.check_out)} · {r.scans} scans · {r.gates} gates
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
  );
}
