"use client";

// PrincipalOperationsView — the principal's campus-operations drill-down.
//
// One screen answers "who is in/out, what's on now, who's on duty":
//   - presence strip (inside / outside / total)
//   - recent in/out by gate
//   - today's classes with live attendance
//   - faculty on duty
//   - staff duty roster
//   - gate open/close schedule
//
// Every row deep-links to the standard record page (/record/<type>/<id>) so the
// principal can click a person/class and go deep. Data from
// /api/principal/operations (real tables, null-tolerant).

import { useEffect, useMemo, useState } from "react";
import { Users, LogIn, LogOut, BookOpen, GraduationCap, ShieldCheck, DoorOpen, RefreshCw, Clock } from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { recordHref } from "@/lib/record-access";
import { roleLabel, roleDescription } from "@/lib/role-meta";

interface OpsData {
  presence: { inside: number; outside: number; total: number };
  todayMovement: Array<{ location_name: string; direction: string; n: number }>;
  classesToday: Array<Record<string, unknown>>;
  facultyToday: Array<Record<string, unknown>>;
  staffShifts: Array<Record<string, unknown>>;
  gateSchedules: Array<Record<string, unknown>>;
  classSchedulesToday: Array<Record<string, unknown>>;
  attendanceToday: Array<Record<string, unknown>>;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "HH:MM" (from a TIME column) → minutes since midnight. Tolerant of "HH:MM:SS".
function toMinutes(t: unknown): number | null {
  if (t == null) return null;
  const m = String(t).match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

// Is now inside [start, end] on the given weekday (weekday 0=Sun…6=Sat, matches
// JS getDay()). Handles overnight windows (start > end) as "open through night".
function isOpenNow(now: Date, weekday: number, startMin: number, endMin: number): boolean {
  const dayNow = now.getDay() === weekday;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (startMin <= endMin) {
    return dayNow && cur >= startMin && cur < endMin;
  }
  // overnight: open today after start OR earlier (from yesterday) before end
  return cur >= startMin || cur < endMin;
}

/** Gate windows that are open right now. */
function gatesOpenNow(now: Date, gates: Array<Record<string, unknown>>) {
  return gates
    .map((g) => {
      const open = toMinutes(g.open_time);
      const close = toMinutes(g.close_time);
      return { g, open, close };
    })
    .filter((w) => w.open != null && w.close != null && isOpenNow(now, Number(w.g.day_of_week), w.open, w.close));
}

/** Duty shifts that are running right now (same weekday + within window). */
function shiftsOnNow(now: Date, shifts: Array<Record<string, unknown>>) {
  return shifts
    .map((s) => ({ s, start: toMinutes(s.start_time), end: toMinutes(s.end_time) }))
    .filter((x) =>
      x.start != null && x.end != null &&
      now.getDay() === Number(x.s.weekday) && isOpenNow(now, Number(x.s.weekday), x.start, x.end),
    );
}

function Card({ label, value, sub, accent, icon: Icon }: {
  label: string; value: React.ReactNode; sub?: string; accent: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}) {
  return (
    <div className="rounded-xl border border-border bg-bg-surface p-3.5 flex flex-col gap-1 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
      style={{ borderLeft: `3px solid ${accent}` }}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
        <Icon className="size-3.5" style={{ color: accent }} /> {label}
      </div>
      <div className="text-2xl font-bold tabular-nums text-text-primary">{value}</div>
      {sub && <div className="text-[11px] text-text-muted">{sub}</div>}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        {hint && <span className="text-[11px] text-text-muted">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export function PrincipalOperationsView() {
  const { data, loading, error, refresh } = useDashboardData<OpsData>("/api/principal/operations");

  // Live clock — drives the "happening now" strip so it stays accurate.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000); // 30s is plenty for windows
    return () => clearInterval(t);
  }, []);

  const movement = useMemo(() => data?.todayMovement ?? [], [data]);
  const classes = useMemo(() => data?.classesToday ?? [], [data]);
  const faculty = useMemo(() => data?.facultyToday ?? [], [data]);
  const shifts = useMemo(() => data?.staffShifts ?? [], [data]);
  const gates = useMemo(() => data?.gateSchedules ?? [], [data]);
  const classSchedules = useMemo(() => data?.classSchedulesToday ?? [], [data]);
  const attendanceToday = useMemo(() => data?.attendanceToday ?? [], [data]);

  const activeGates = useMemo(() => gatesOpenNow(now, gates), [now, gates]);
  const activeShifts = useMemo(() => shiftsOnNow(now, shifts), [now, shifts]);

  // Split today's class schedule into RUNNING / SCHEDULED / IDLE by current time.
  const { running, scheduled, idle } = useMemo(() => {
    const curMin = now.getHours() * 60 + now.getMinutes();
    const running: Array<Record<string, unknown>> = [];
    const scheduled: Array<Record<string, unknown>> = [];
    for (const cs of classSchedules) {
      const start = toMinutes(cs.start_time);
      const end = toMinutes(cs.end_time);
      if (start == null || end == null) { scheduled.push(cs); continue; }
      if (curMin >= start && curMin < end) running.push(cs);
      else scheduled.push(cs);
    }
    // Classes with no schedule entry today are "idle".
    const scheduledIds = new Set(classSchedules.map((cs) => String(cs.class_id)));
    const idle = classes.filter((c) => !scheduledIds.has(String(c.class_id)));
    return { running, scheduled, idle };
  }, [classSchedules, classes, now]);

  if (loading) {
    return <div className="p-6 text-sm text-text-muted">Loading campus operations…</div>;
  }
  if (error || !data) {
    return (
      <div className="p-6 text-sm">
        <p className="text-text-muted">Could not load operations: {error}</p>
        <button onClick={() => refresh()} className="mt-2 text-xs text-action-primary">Retry</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Presence strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card label="Inside now" value={data.presence.inside} accent="var(--action-success)" icon={LogIn} sub="on campus" />
        <Card label="Outside" value={data.presence.outside} accent="var(--action-warning)" icon={LogOut} sub="off campus" />
        <Card label="Total tracked" value={data.presence.total} accent="var(--action-primary)" icon={Users} />
        <Card label="Classes today" value={classes.length} accent="var(--action-info)" icon={BookOpen} sub="active teaching groups" />
      </div>

      {/* Happening now — live clock + open gate windows + running duty shifts */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <span className="inline-flex items-center gap-1.5">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              Happening now
            </span>
            <span className="flex items-center gap-1 text-xs font-mono text-text-muted">
              <Clock className="size-3.5" /> {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
          <span className="text-[11px] text-text-muted">{WEEKDAYS[now.getDay()]}, {now.toLocaleDateString([], { month: "short", day: "numeric" })}</span>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-bg-surface/60 p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Gates open now</div>
            {activeGates.length === 0 ? (
              <p className="mt-1 text-xs text-text-muted">No gate windows open at this time.</p>
            ) : (
              <ul className="mt-1 space-y-0.5">
                {activeGates.map((w, i) => (
                  <li key={i} className="text-xs text-text-primary">
                    <span className="font-mono">{String(w.g.name ?? w.g.location_code)}</span>
                    <span className="text-text-muted"> · {w.open}–{w.close}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-lg border border-border bg-bg-surface/60 p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">On duty now</div>
            {activeShifts.length === 0 ? (
              <p className="mt-1 text-xs text-text-muted">No duty shift active at this time.</p>
            ) : (
              <ul className="mt-1 space-y-0.5">
                {activeShifts.map((x, i) => (
                  <li key={i} className="text-xs">
                    <a href={recordHref("user", String(x.s.user_id))} className="font-medium text-text-primary hover:underline">
                      {String(x.s.name) || String(x.s.user_id)}
                    </a>
                    <span className="text-text-muted"> · {String(x.start)}–{String(x.end)}</span>
                    {x.s.role_label ? (
                      <span className="ml-1 rounded border border-border bg-bg-elevated px-1 py-0.5 text-[9px] uppercase tracking-wide text-text-muted">
                        {roleLabel(String(x.s.role_label))}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={() => refresh()} className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-border bg-bg-elevated text-xs hover:bg-bg-surface">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Movement */}
        <Section title="Recent in / out (24h)" hint="by gate">
          {movement.length === 0 ? (
            <p className="text-xs text-text-muted">No movement recorded in the last 24h.</p>
          ) : (
            <ul className="space-y-1.5">
              {movement.slice(0, 8).map((m, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-text-primary">
                    <span className={`inline-flex size-5 items-center justify-center rounded-full ${m.direction === "IN" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                      {m.direction === "IN" ? <LogIn className="size-3" /> : <LogOut className="size-3" />}
                    </span>
                    {m.location_name}
                  </span>
                  <span className="font-mono text-text-muted">{m.n}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Classes + attendance */}
        <Section title="Today's classes" hint={`${classes.length} groups`}>
          {classes.length === 0 ? (
            <p className="text-xs text-text-muted">No active classes configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wide text-text-muted border-b border-border">
                    <th className="py-1.5 pr-2">Class</th>
                    <th className="py-1.5 pr-2">Teacher</th>
                    <th className="py-1.5 pr-2">Room</th>
                    <th className="py-1.5 text-right">Present</th>
                  </tr>
                </thead>
                <tbody>
                  {classes.slice(0, 8).map((c) => {
                    const label = `${String(c.department_id ?? "")} Y${String(c.year)} ${String(c.section)}`.trim();
                    const cap = Number(c.capacity ?? 0);
                    const present = Number(c.present_today ?? 0);
                    const pct = cap > 0 ? Math.round((present / cap) * 100) : null;
                    return (
                      <tr key={String(c.class_id)} className="border-b border-border/50 hover:bg-bg-elevated/40">
                        <td className="py-1.5 pr-2">
                          <a href={recordHref("class", String(c.class_id))} className="font-mono text-text-primary hover:underline">
                            {label}
                          </a>
                        </td>
                        <td className="py-1.5 pr-2">
                          <a
                            href={c.class_teacher ? recordHref("user", String(c.class_teacher)) : undefined}
                            className="hover:underline hover:text-action-primary"
                          >
                            {c.class_teacher ? String(c.class_teacher) : "—"}
                          </a>
                        </td>
                        <td className="py-1.5 pr-2 text-text-muted">{String(c.room_number ?? "—")}</td>
                        <td className="py-1.5 text-right font-mono">
                          <span className={pct !== null && pct < 60 ? "text-action-danger" : "text-action-success"}>
                            {present}{cap > 0 ? `/${cap}` : ""}{pct !== null ? ` (${pct}%)` : ""}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* Classes: running / scheduled / idle (from class_schedule) */}
        <Section title="Classes today" hint={`${running.length} running · ${scheduled.length} scheduled · ${idle.length} idle`}>
          {classSchedules.length === 0 && classes.length === 0 ? (
            <p className="text-xs text-text-muted">No classes on the timetable yet. Add a class + schedule entry.</p>
          ) : (
            <div className="space-y-3">
              {/* Running */}
              {running.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-400">
                    <span className="relative flex size-2">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                      <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                    </span>
                    Running now
                  </div>
                  <div className="space-y-1.5">
                    {running.map((cs, i) => {
                      const label = `${String(cs.department_id ?? "")} Y${String(cs.year)} ${String(cs.section)}`.trim()
                        || String(cs.class_name ?? "");
                      return (
                        <div key={i} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-2.5 py-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <a href={recordHref("class", String(cs.class_id))} className="font-mono font-medium text-text-primary hover:underline truncate">
                              {label}
                            </a>
                            <span className="text-text-muted shrink-0">{String(cs.start_time)}–{String(cs.end_time)}</span>
                            {cs.room != null && <span className="text-text-muted shrink-0">· {String(cs.room)}</span>}
                          </div>
                          {cs.teacher_name ? (
                            <a href={recordHref("user", String(cs.teacher_id))} className="text-text-muted hover:underline shrink-0">
                              {String(cs.teacher_name)}
                            </a>
                          ) : null}                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Scheduled (not yet running) */}
              {scheduled.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">Up next</div>
                  <div className="space-y-1">
                    {scheduled.slice(0, 6).map((cs, i) => {
                      const label = `${String(cs.department_id ?? "")} Y${String(cs.year)} ${String(cs.section)}`.trim()
                        || String(cs.class_name ?? "");
                      return (
                        <div key={i} className="flex items-center justify-between gap-2 text-xs text-text-muted">
                          <span className="font-mono">{String(cs.start_time)}–{String(cs.end_time)}</span>
                          <a href={recordHref("class", String(cs.class_id))} className="font-medium text-text-primary hover:underline">{label}</a>
                          {cs.teacher_name != null && <span className="shrink-0">{String(cs.teacher_name)}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Idle — active classes with no schedule today */}
              {idle.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">No class today</div>
                  <div className="flex flex-wrap gap-1.5">
                    {idle.slice(0, 6).map((c, i) => {
                      const label = `${String(c.department_id ?? "")} Y${String(c.year)} ${String(c.section)}`.trim();
                      return (
                        <a key={i} href={recordHref("class", String(c.class_id))}
                          className="rounded-full border border-border bg-bg-elevated px-2 py-0.5 text-[10px] text-text-muted hover:text-text-primary">
                          {label}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Section>

        {/* Attendance by class / batch */}
        <Section title="Attendance by class" hint={`${attendanceToday.length} groups today`}>
          {attendanceToday.length === 0 ? (
            <p className="text-xs text-text-muted">No attendance data recorded today yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wide text-text-muted border-b border-border">
                    <th className="py-1.5 pr-2">Class</th>
                    <th className="py-1.5 pr-2">Batch</th>
                    <th className="py-1.5 text-right">Enrolled</th>
                    <th className="py-1.5 text-right">Present</th>
                    <th className="py-1.5 text-right">Absent</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceToday.slice(0, 12).map((a, i) => {
                    const label = `${String(a.department_id ?? "")} Y${String(a.year)} ${String(a.section)}`.trim();
                    const enrolled = Number(a.enrolled ?? 0);
                    const present = Number(a.present ?? 0);
                    const absent = Math.max(0, enrolled - present);
                    const pct = enrolled > 0 ? Math.round((present / enrolled) * 100) : null;
                    return (
                      <tr key={i} className="border-b border-border/50 hover:bg-bg-elevated/40">
                        <td className="py-1.5 pr-2">
                          <a href={recordHref("class", String(a.class_id))} className="font-mono text-text-primary hover:underline">{label}</a>
                        </td>
                        <td className="py-1.5 pr-2 text-text-muted">{String(a.section)}</td>
                        <td className="py-1.5 text-right font-mono text-text-muted">{enrolled}</td>
                        <td className="py-1.5 text-right font-mono text-action-success">{present}</td>
                        <td className="py-1.5 text-right font-mono text-action-danger">{absent}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* Faculty on duty */}
        <Section title="Faculty on duty" hint={`${faculty.length} teaching today`}>
          {faculty.length === 0 ? (
            <p className="text-xs text-text-muted">No faculty assignments for active classes.</p>
          ) : (
            <ul className="space-y-1.5">
              {faculty.slice(0, 10).map((f, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-xs">
                  <a href={recordHref("user", String(f.faculty_id))} className="font-medium text-text-primary hover:underline">{String(f.name)}</a>
                  <span className="text-text-muted font-mono">{String(f.subject_code)} · {String(f.department_id)} Y{String(f.year)}{String(f.section)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Staff duty */}
        <Section title="Staff duty roster" hint={`${shifts.length} patterns`}>
          {shifts.length === 0 ? (
            <p className="text-xs text-text-muted">No duty patterns on file. (Seed the shifts table.)</p>
          ) : (
            <ul className="space-y-1.5">
              {shifts.slice(0, 10).map((s, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-xs">
                  <a href={recordHref("user", String(s.user_id))} className="font-medium text-text-primary hover:underline">{String(s.name) || String(s.user_id)}</a>
                  <span className="text-text-muted font-mono">
                    {WEEKDAYS[Number(s.weekday)]} {String(s.start_time)}–{String(s.end_time)}{s.role_label ? ` · ${roleLabel(String(s.role_label))}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Gate schedule */}
        <Section title="Gate schedules" hint={`${gates.length} windows`}>
          {gates.length === 0 ? (
            <p className="text-xs text-text-muted">No gate open/close windows configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wide text-text-muted border-b border-border">
                    <th className="py-1.5 pr-2">Gate</th>
                    <th className="py-1.5 pr-2">Day</th>
                    <th className="py-1.5 pr-2">Open</th>
                    <th className="py-1.5 text-right">Close</th>
                  </tr>
                </thead>
                <tbody>
                  {gates.slice(0, 10).map((g, i) => (
                    <tr key={i} className="border-b border-border/50">
                      <td className="py-1.5 pr-2 font-mono text-text-primary">{String(g.name ?? g.location_code)}</td>
                      <td className="py-1.5 pr-2 text-text-muted">{WEEKDAYS[Number(g.day_of_week)]}</td>
                      <td className="py-1.5 pr-2 font-mono">{String(g.open_time)}</td>
                      <td className="py-1.5 text-right font-mono">{String(g.close_time)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <p className="text-[11px] text-text-muted flex items-center gap-1.5">
        <GraduationCap className="size-3.5" /> <ShieldCheck className="size-3.5" /> <DoorOpen className="size-3.5" />
        Click any person to open their full record. Data comes from live campus tables — empty sections mean no records yet, not missing data.
      </p>
    </div>
  );
}