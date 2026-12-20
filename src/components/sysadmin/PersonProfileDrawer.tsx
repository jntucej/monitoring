"use client";

// PersonProfileDrawer — the universal "open a person's full record" panel.
// Open it with a userId (or unique_id) and it fetches the complete profile
// from GET /api/admin/people/:id and renders: identity, presence, in/out
// movement, and role-specific details (student / faculty / worker / security).
//
// This is the one component that turns every bare name in the roster /
// branch / hierarchy views into a real, navigable record.

import { useEffect, useState } from "react";
import {
  X, RefreshCw, MapPin, DoorOpen, LogIn, LogOut, User, Building2,
  GraduationCap, Briefcase, ShieldCheck, Loader2, ListChecks,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { cn } from "@/lib/utils";
import { roleLabel, roleDescription, roleDuties } from "@/lib/role-meta";

export interface PersonProfile {
  person: {
    id: string; uniqueId: string; name: string; role: string; email: string;
    phone: string | null; departmentId: string | null; status: string;
    flagStatus: string | null; createdAt: string; lastLoginAt: string | null;
  };
  presence: { state: string; lastGate: string | null; since: string } | null;
  movement: Array<{ direction: string; reason: string | null; location_name: string; timestamp: string; is_manual: boolean }>;
  student: Record<string, unknown> | null;
  employee: Record<string, unknown> | null;
  taughtClasses: Array<Record<string, unknown>>;
  attendance: Record<string, unknown> | null;
  operatedGates: Array<Record<string, unknown>>;
  shifts: Array<Record<string, unknown>>;
  nextShifts: Array<Record<string, unknown>>;
}

function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function RoleBadge({ role }: { role: string }) {
  const color =
    role === "student" ? "var(--action-primary)" :
    ["faculty", "hod"].includes(role) ? "var(--action-info)" :
    ["staff", "worker", "operator"].includes(role) ? "var(--action-success)" :
    ["supervisor", "caretaker"].includes(role) ? "var(--action-warning)" :
    "var(--text-muted)";
  return (
    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase" style={{ border: `1px solid ${color}`, color }}>
      {roleLabel(role)}
    </span>
  );
}

/** What this role is + the fixed things it manages. */
function RoleContext({ role }: { role: string }) {
  const duties = roleDuties(role);
  if (!roleDescription(role) && duties.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1 flex items-center gap-1">
        <ListChecks className="size-3" /> {roleLabel(role)}
      </div>
      {roleDescription(role) && <p className="text-xs text-zinc-400">{roleDescription(role)}</p>}
      {duties.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {duties.map((d, i) => (
            <span key={i} className="rounded bg-white/5 border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-400">{d}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
      <div className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="text-sm font-semibold text-white mt-0.5">{value}</div>
    </div>
  );
}

export function PersonProfileDrawer({
  userId,
  onClose,
}: {
  userId: string;
  onClose: () => void;
}) {
  const { data, loading, error, refresh } = useDashboardData<PersonProfile>(`/api/admin/people/${userId}`);

  // keyboard: Esc closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (loading) {
    return (
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-bg-base border-l border-white/10 p-5 flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="size-4 animate-spin" /> Loading profile…
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-bg-base border-l border-white/10 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold">Profile</h2>
          <button onClick={onClose} className="p-1"><X className="size-4" /></button>
        </div>
        <p className="text-xs text-zinc-500">Could not load this person&apos;s record. {error}</p>
      </div>
    );
  }

  const p = data.person;
  const isStudent = p.role === "student";
  const isFaculty = ["faculty", "hod"].includes(p.role);
  const isWorker = ["worker", "staff", "operator"].includes(p.role);
  const isSecurity = ["supervisor", "caretaker", "chief_warden"].includes(p.role);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Profile of ${p.name}`}
      className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-bg-base border-l border-white/10 overflow-y-auto"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 bg-bg-base/95 backdrop-blur border-b border-white/10 p-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-white truncate">{p.name}</span>
            <RoleBadge role={p.role} />
          </div>
          <p className="text-[11px] font-mono text-zinc-500 mt-0.5">{p.uniqueId} · {p.email}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={() => refresh()} className="p-1.5 rounded hover:bg-white/10" aria-label="Refresh">
            <RefreshCw className="size-3.5 text-zinc-400" />
          </button>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-white/10" aria-label="Close">
            <X className="size-4 text-zinc-400" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Status + presence */}
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Status" value={
            <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-semibold",
              p.status === "ACTIVE" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400")}>
              {p.status}
            </span>
          } />
          <Stat label="On campus" value={
            data.presence ? (
              <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-semibold",
                data.presence.state === "IN" ? "bg-emerald-500/15 text-emerald-400" : "bg-zinc-500/15 text-zinc-400")}>
                {data.presence.state === "IN" ? "Inside" : "Outside"}
                {data.presence.lastGate ? ` · ${data.presence.lastGate}` : ""}
              </span>
            ) : "—"
          } />
        </div>
        {p.flagStatus && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-400">
            Flag: {p.flagStatus}
          </div>
        )}

        {/* What this role is + what it manages */}
        <RoleContext role={p.role} />

        {/* Contact */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1.5">Contact</div>
          <div className="text-xs text-zinc-300 space-y-0.5">
            <div>{p.phone ?? "No phone"}</div>
            <div>{p.lastLoginAt ? `Last login ${relTime(p.lastLoginAt)}` : "Never logged in"}</div>
          </div>
        </div>

        {/* Student detail */}
        {isStudent && data.student && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1.5 flex items-center gap-1">
              <GraduationCap className="size-3" /> Student record
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
              {data.student.roll ? <div>Roll: <span className="font-mono">{String(data.student.roll)}</span></div> : null}
              {data.student.year ? <div>Year: {String(data.student.year)}</div> : null}
              {data.student.section ? <div>Section: {String(data.student.section)}</div> : null}
              {data.student.hostel_block ? <div>Hostel: {String(data.student.hostel_block)}</div> : null}
              {data.student.department ? <div>Branch: {String(data.student.department)}</div> : null}
            </div>
            {data.attendance ? (
              <div className="mt-2 text-[11px] text-zinc-500">
                Attendance: {Number((data.attendance as { present?: number; total?: number }).present ?? 0)}/{Number((data.attendance as { total?: number }).total ?? 0)}
                {" "}({(data.attendance as { pct?: number }).pct ?? 0}%)
              </div>
            ) : null}
          </div>
        )}

        {/* Faculty / worker detail */}
        {(isFaculty || isWorker) && data.employee && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1.5 flex items-center gap-1">
              <Briefcase className="size-3" /> Work record
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
              {data.employee.employee_id ? <div>Emp ID: <span className="font-mono">{String(data.employee.employee_id)}</span></div> : null}
              {data.employee.designation ? <div>Designation: {String(data.employee.designation)}</div> : null}
              {data.employee.joining_date ? <div>Joined: {String(data.employee.joining_date)}</div> : null}
              {(data.employee as { is_hod?: boolean }).is_hod ? <div>Head of Dept: Yes</div> : null}
            </div>
            {data.taughtClasses.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1">Teaching ({data.taughtClasses.length})</div>
                <div className="flex flex-wrap gap-1">
                  {data.taughtClasses.map((c) => (
                    <span key={String(c.class_id)} className="px-1.5 py-0.5 rounded bg-white/5 text-[11px] text-zinc-300">
                      {c.label ? String(c.label) : String(c.class_id)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Security detail */}
        {isSecurity && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1.5 flex items-center gap-1">
              <ShieldCheck className="size-3" /> Duty
            </div>
            {data.operatedGates.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {data.operatedGates.map((g) => (
                  <span key={String(g.id)} className="px-1.5 py-0.5 rounded bg-white/5 text-[11px] text-zinc-300">
                    {g.location_code ? String(g.location_code) : String(g.name)}
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-xs text-zinc-500">No assigned gates on file.</div>
            )}
          </div>
        )}

        {/* Duty / shift roster */}
        {(data.shifts?.length || data.nextShifts?.length ? true : false) && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1.5 flex items-center gap-1">
              <DoorOpen className="size-3" /> Shift / duty roster
            </div>
            {data.shifts?.length ? (
              <div className="space-y-1">
                {data.shifts.map((s, i) => {
                  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                  const gate = s.location_code ? String(s.location_code) : s.location_name ? String(s.location_name) : "—";
                  return (
                    <div key={String(s.id) ?? i} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-zinc-300">
                        {weekdays[Number(s.weekday)]} · {String(s.start_time)}–{String(s.end_time)}
                        {s.role_label ? <span className="text-zinc-500"> ({String(s.role_label)})</span> : null}
                      </span>
                      <span className="font-mono text-zinc-500">{gate}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-zinc-500 mb-1">No recurring duty pattern on file.</div>
            )}
            {data.nextShifts?.length ? (
              <div className="mt-2 pt-2 border-t border-white/10">
                <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1">Upcoming</div>
                <div className="space-y-1">
                  {data.nextShifts.map((si, i) => (
                    <div key={String(si.shift_date) ?? i} className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                      <span>{new Date(si.shift_date as string).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · {String((si.starts_at as string).slice(11, 16))}</span>
                      <span className="font-mono">{si.location_code ? String(si.location_code) : si.location_name ? String(si.location_name) : "—"}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* In / out movement */}
        <div>
          <div className="text-[10px] uppercase tracking-wide text-zinc-500 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1"><MapPin className="size-3" /> In / out ({data.movement.length})</span>
          </div>
          {data.movement.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3">No movement recorded.</p>
          ) : (
            <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {data.movement.map((m, i) => (
                <li key={i} className="flex items-center gap-2 text-xs">
                  <span className={cn("inline-flex size-5 items-center justify-center rounded-full shrink-0",
                    m.direction === "IN" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400")}>
                    {m.direction === "IN" ? <LogIn className="size-3" /> : <LogOut className="size-3" />}
                  </span>
                  <span className="text-zinc-300 flex-1 truncate">{m.location_name}</span>
                  {m.is_manual && <span className="text-[9px] text-amber-400">manual</span>}
                  <span className="text-zinc-500 shrink-0">{relTime(m.timestamp)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}