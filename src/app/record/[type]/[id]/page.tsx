"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
// /record/[type]/[id] — the standard record page.
//
// One route serves every record type. It:
//   - reads the type + id from the dynamic segments,
//   - fetches the full record from the type's canonical source,
//   - shows the record body,
//   - computes which ACTIONS the signed-in caller may perform (record-access)
//     and renders only those, with confirmation on destructive verbs.
//
// Read access is tier-gated; write access is enforced again server-side on
// each action endpoint (this page only decides what to offer).

import { useParams } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import { actionsFor, viewTierFor, type RecordType } from "@/lib/record-access";
import { getRoleTier } from "@/lib/alert-hierarchy";
import { useUIStore } from "@/stores/uiStore";


import { RecordShell } from "@/components/records/RecordShell";
import { roleLabel, roleDescription, roleDuties } from "@/lib/role-meta";
import { useEffect, useState, type ReactNode } from "react";

// ── record fetcher per type ──────────────────────────────────────────────────
// Returns a plain record + the title/fields to display. Types with no live
// endpoint yet degrade to a placeholder record (never a fabricated value).
type Resolved =
  | { ok: true; record: Record<string, unknown>; title: string; subtitle?: string; meta: Array<{ label: string; value: string }> }
  | { ok: false; title: string };

export default function RecordPage() {
  const user = useAuthStore((s) => s.user);
  const addToast = useUIStore((s) => s.addToast);

  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Dynamic segments are read client-side via useParams (this is a client page).
  const segments = useParams();
  const type = (segments.type as string) as RecordType;
  const id = segments.id as string;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const out = await fetchRecord(type, id, user?.id ?? "");
        if (!cancelled) setResolved(out);
      } catch {
        if (!cancelled) setResolved({ ok: false, title: `${type} record` });
      }
    })();
    return () => { cancelled = true; };
  }, [type, id, user?.id]);

  if (resolved === null) {
    return <div className="p-6 text-sm text-text-muted">Loading record…</div>;
  }

  // View gate: if the caller's tier is below the record's floor, show a
  // notice instead of the body. (Server endpoints re-enforce this.)
  if (user) {
    const tier = getRoleTier(user.role);
    if (tier < viewTierFor(type)) {
      return (
        <RecordShell title={`${type} record`} backHref="/">
          <p className="text-sm text-text-muted">
            You need a higher authority level to view this {type} record.
          </p>
        </RecordShell>
      );
    }
  }

  const record = resolved.ok ? resolved.record : {};
  const actions = user ? actionsFor(type, record, { role: user.role, userId: user.id }) : [];

  const run = async (endpoint: string, method: string, body: Record<string, unknown>, label: string, destructive?: boolean) => {
    if (destructive && !window.confirm(`Confirm: ${label}? This may be irreversible.`)) return;
    setBusy(label);
    try {
      const url = endpoint.replace(":id", encodeURIComponent(id));
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: method === "GET" ? undefined : JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.error?.message ?? json?.message ?? `HTTP ${res.status}`);
      }
      addToast({ message: `${label} done`, variant: "success" });
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : `${label} failed`, variant: "error" });
    } finally {
      setBusy(null);
    }
  };

  const actionButtons = actions.map((a) => (
    <button
      key={a.label}
      type="button"
      disabled={busy !== null}
      onClick={() => run(a.endpoint, a.method, a.body ?? {}, a.label, a.destructive)}
      className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
        a.destructive
          ? "border border-action-danger/40 text-action-danger hover:bg-action-danger/10"
          : "border border-border bg-bg-elevated text-text-primary hover:bg-bg-surface"
      }`}
      title={a.note ? `${a.label} — ${a.note}` : a.label}
    >
      {busy === a.label ? "…" : a.label}
    </button>
  ));

  if (!resolved.ok) {
    return (
      <RecordShell title={resolved.title} subtitle={`No live data source for this ${type} yet.`} backHref="/">
        <p className="text-sm text-text-muted">This record type has not been connected to a backend source.</p>
      </RecordShell>
    );
  }

  const hasActions = actionButtons.length > 0;

  return (
    <RecordShell
      title={resolved.title}
      subtitle={resolved.subtitle}
      backHref="/"
      backLabel={`Back to ${type}s`}
      recordMeta={resolved.meta.map((m) => ({ label: m.label, value: m.value }))}
      actions={hasActions ? actionButtons : (
        <span className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs text-text-muted">
          View only — no actions for your role
        </span>
      )}
    >
      {type === "user" && <PersonRecordBody record={record} />}
      {type === "class" && <ClassRecordBody record={record} id={id} />}
      {!["user", "class"].includes(type) && <GenericRecordBody record={record} recordType={type} />}
      {!hasActions && type !== "user" && (
        <p className="mt-4 text-xs text-text-muted">
          This record type shows its canonical fields above; manage actions become available here once your role is authorized for them.
        </p>
      )}
    </RecordShell>
  );
}

// ── fetchers ──────────────────────────────────────────────────────────────────
async function fetchRecord(type: RecordType, id: string, _userId: string): Promise<Resolved> {
  const get = async (url: string): Promise<Record<string, unknown> | null> => {
    const res = await fetch(url, { headers: getAuthHeaders(), cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json().catch(() => ({}));
    return json?.data ?? json ?? null;
  };

  switch (type) {
    case "user": {
      const data = await get(`/api/admin/people/${id}`);
      if (!data) return { ok: false, title: "Person" };
      const p = (data.person ?? {}) as Record<string, unknown>;
      return {
        ok: true,
        record: data as unknown as Record<string, unknown>,
        title: String(p.name ?? "Person"),
        subtitle: `${String(p.role)} · ${String(p.uniqueId)}`,
        meta: [
          { label: "ID", value: String(p.uniqueId ?? p.id ?? "—") },
          { label: "Role", value: String(p.role ?? "—") },
          { label: "Status", value: String(p.status ?? "—") },
          { label: "Email", value: String(p.email ?? "—") },
          { label: "Phone", value: String(p.phone ?? "—") },
        ],
      };
    }
    case "class": {
      const data = await get(`/api/classes/${id}`);
      if (!data) return { ok: false, title: "Class" };
      const c = data as Record<string, unknown>;
      const dept = String(c.departmentId ?? c.department_id ?? "");
      const label = [dept, `Y${String(c.year ?? "")}`, String(c.section ?? "")].filter(Boolean).join(" ") || "Class";
      return {
        ok: true,
        record: { ...c, class_teacher_id: c.classTeacherId ?? c.class_teacher_id },
        title: label,
        subtitle: c.program ? String(c.program) : "Teaching group",
        meta: [
          { label: "Teacher", value: c.classTeacherId ? String(c.classTeacherId) : "—" },
          { label: "Room", value: String(c.roomNumber ?? c.room_number ?? "—") },
          { label: "Capacity", value: String(c.capacity ?? "—") },
          { label: "Active", value: String(c.isActive ?? c.is_active ?? "—") },
        ],
      };
    }
    // ── list-only BFFs: fetch the collection and filter to the requested id ──
    case "maintenance": {
      const list = await get(`/api/admin/maintenance`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const m = arr.find((x) => String(x.id) === id);
      if (!m) return { ok: false, title: "Maintenance" };
      return {
        ok: true,
        record: m,
        title: String(m.name ?? "Maintenance window"),
        subtitle: m.enabled ? "Enabled" : "Disabled",
        meta: [
          { label: "Starts", value: String(m.starts_at ?? "—") },
          { label: "Ends", value: String(m.ends_at ?? "—") },
        ],
      };
    }
    case "shift": {
      const list = await get(`/api/admin/shifts`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const s = arr.find((x) => String(x.id) === id);
      if (!s) return { ok: false, title: "Shift" };
      return {
        ok: true,
        record: s,
        title: String(s.name ?? s.role_label ?? "Shift"),
        subtitle: `Weekday ${String(s.weekday ?? "?")}`,
        meta: [
          { label: "Time", value: `${String(s.start_time ?? "")}–${String(s.end_time ?? "")}` },
          { label: "Gate", value: String(s.gate_code ?? "—") },
        ],
      };
    }
    case "webhook": {
      const list = await get(`/api/admin/webhooks`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const w = arr.find((x) => String(x.id) === id);
      if (!w) return { ok: false, title: "Webhook" };
      return {
        ok: true,
        record: w,
        title: String(w.name ?? "Webhook"),
        subtitle: String(w.event ?? ""),
        meta: [
          { label: "URL", value: String(w.url ?? "—") },
          { label: "Active", value: String(w.is_active ?? w.active ?? "—") },
        ],
      };
    }
    case "notification": {
      const list = await get(`/api/admin/notifications`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const n = arr.find((x) => String(x.id) === id);
      if (!n) return { ok: false, title: "Notification" };
      return {
        ok: true,
        record: n,
        title: String(n.title ?? "Notification"),
        meta: [
          { label: "Channel", value: String(n.channel ?? "—") },
          { label: "Created", value: String(n.created_at ?? "—") },
        ],
      };
    }
    case "department": {
      const list = await get(`/api/admin/departments`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const d = arr.find((x) => String(x.id) === id || String(x.code) === id || String(x.department_id) === id);
      if (!d) return { ok: false, title: "Department" };
      return {
        ok: true,
        record: d,
        title: String(d.name ?? d.code ?? "Department"),
        subtitle: String(d.code ?? ""),
        meta: [
          { label: "Code", value: String(d.code ?? "—") },
          { label: "Head", value: String(d.head_name ?? d.head ?? "—") },
        ],
      };
    }
    case "incident": {
      const list = await get(`/api/hostel-manager/incidents`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const inc = arr.find((x) => String(x.id) === id);
      if (!inc) return { ok: false, title: "Incident" };
      return {
        ok: true,
        record: inc,
        title: String(inc.title ?? inc.type ?? "Incident"),
        subtitle: String(inc.status ?? ""),
        meta: [
          { label: "Status", value: String(inc.status ?? "—") },
          { label: "Reported", value: String(inc.created_at ?? "—") },
        ],
      };
    }
    case "permission": {
      const list = await get(`/api/permissions`);
      const arr = Array.isArray(list) ? (list as unknown as Record<string, unknown>[]) : [];
      const p = arr.find((x) => String(x.id) === id || String(x.ticket_number) === id);
      if (!p) return { ok: false, title: "Permission" };
      return {
        ok: true,
        record: p,
        title: String(p.ticket_number ?? p.workflow_type ?? "Permission request"),
        subtitle: String(p.status ?? ""),
        meta: [
          { label: "Ticket", value: String(p.ticket_number ?? "—") },
          { label: "Status", value: String(p.status ?? "—") },
          { label: "Stage", value: String(p.current_stage ?? "—") },
        ],
      };
    }
    default:
      // No dedicated BFF yet for this type — surface a placeholder so the page
      // still renders and the action buttons (if authorized) remain usable.
      return { ok: true, record: { id }, title: `${type} ${id}`, subtitle: "Connected source pending." , meta: [{ label: "ID", value: id }] };
  }
}

// ── small consistent section card used by record bodies ─────────────────────
function RecordSection({ label, empty, children }: { label: string; empty?: string; children?: ReactNode }) {
  if (children == null) {
    return (
      <section className="rounded-xl border border-border bg-bg-surface p-4 text-sm">
        <div className="text-xs uppercase tracking-wide text-text-muted">{label}</div>
        <p className="mt-1 text-xs text-text-muted">{empty ?? "No data yet."}</p>
      </section>
    );
  }
  return (
    <section className="rounded-xl border border-border bg-bg-surface p-4 text-sm">
      <div className="mb-2 text-xs uppercase tracking-wide text-text-muted">{label}</div>
      {children}
    </section>
  );
}

// ── person-specific body: role context, presence, movement, shifts ──────────
function PersonRecordBody({ record }: { record: Record<string, unknown> }) {
  const r = record as {
    person?: { role?: string };
    presence?: { state: string; lastGate: string | null; since: string } | null;
    movement?: Array<{ direction: string; gate_name: string; timestamp: string }>;
    shifts?: Array<Record<string, unknown>>;
    nextShifts?: Array<Record<string, unknown>>;
  };
  const role = r.person?.role ?? "";
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <div className="space-y-4">
      <RecordSection label="Role">
        <div className="text-sm font-medium text-text-primary">{roleLabel(role)}</div>
        {roleDescription(role) && <div className="mt-0.5 text-xs text-text-muted">{roleDescription(role)}</div>}
        {roleDuties(role).length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {roleDuties(role).map((d, i) => (
              <span key={i} className="rounded border border-border bg-bg-elevated px-1.5 py-0.5 text-[10px] text-text-muted">{d}</span>
            ))}
          </div>
        )}
      </RecordSection>

      {/* Duties today — role-specific schedule (from shifts + class_schedule) */}
      <RecordSection
        label="Duties today"
        empty="No schedule entries found for today."
        children={(r.shifts?.length || r.nextShifts?.length) ? (
          <div className="space-y-1.5">
            {/* Shifts */}
            {(r.shifts ?? []).map((s, i) => (
              <div key={`sh-${i}`} className="flex items-center justify-between text-xs rounded-lg border border-border bg-bg-elevated/40 px-2 py-1.5">
                <span className="font-medium text-text-primary">
                  {weekdays[Number(s.weekday)]} · {String(s.start_time)}–{String(s.end_time)}
                </span>
                <span className="text-text-muted font-mono text-[10px]">
                  {s.gate_code ? `${String(s.gate_code)} · ` : ""}
                  {s.role_label ? roleLabel(String(s.role_label)) : ""}
                </span>
              </div>
            ))}
            {(r.nextShifts ?? []).map((s, i) => (
              <div key={`ns-${i}`} className="flex items-center justify-between text-xs rounded-lg border border-border bg-bg-elevated/20 px-2 py-1.5 opacity-70">
                <span className="font-medium text-text-primary">
                  {weekdays[Number(s.weekday)]} · {String(s.start_time)}–{String(s.end_time)}
                </span>
                <span className="text-text-muted font-mono text-[10px]">up next</span>
              </div>
            ))}
          </div>
        ) : undefined}
      />

      <RecordSection
        label="On campus"
        empty="No current in/out state recorded."
        children={r.presence ? (
          <div className="font-semibold">
            <span className={r.presence.state === "IN" ? "text-action-success" : "text-text-muted"}>
              {r.presence.state === "IN" ? "Inside" : "Outside"}
            </span>
            {r.presence.lastGate ? <span className="font-normal text-text-muted"> · last at {r.presence.lastGate}</span> : null}
          </div>
        ) : undefined}
      />
      <RecordSection
        label={`Recent in / out (${r.movement?.length ?? 0})`}
        empty="No movement recorded."
        children={r.movement && r.movement.length > 0 ? (
          <ul className="space-y-1">
            {r.movement.slice(0, 8).map((m, i) => (
              <li key={i} className="flex items-center justify-between text-xs">
                <span className={m.direction === "IN" ? "text-action-success" : "text-action-danger"}>
                  {m.direction === "IN" ? "In" : "Out"} · {m.gate_name}
                </span>
                <span className="text-text-muted">{new Date(m.timestamp).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : undefined}
      />
      <RecordSection
        label="Shift / duty roster"
        empty="No duty pattern on file."
        children={(r.shifts?.length || r.nextShifts?.length) ? (
          <ul className="space-y-1 text-xs">
            {(r.shifts ?? []).map((s, i) => (
              <li key={i}>
                {weekdays[Number(s.weekday)]} · {String(s.start_time)}–{String(s.end_time)}
                {s.gate_code ? ` · ${String(s.gate_code)}` : ""}
              </li>
            ))}
            {(r.nextShifts ?? []).map((s, i) => (
              <li key={`n${i}`} className="text-text-muted">
                {new Date(String(s.shift_date)).toLocaleDateString()} · upcoming
              </li>
            ))}
          </ul>
        ) : undefined}
      />
      <DrillDownNav links={[{ href: "/", label: "Home" }]} />
    </div>
  );
}

// ── class-specific body: teacher link + today's attendance ───────────────────
function ClassRecordBody({ record, id }: { record: Record<string, unknown>; id: string }) {
  const c = record as Record<string, unknown>;
  const teacher = c.class_teacher_id ? String(c.class_teacher_id) : "";
  const [attendance, setAttendance] = useState<{
    rollup: Record<string, unknown>;
    roster: Array<Record<string, unknown>>;
  } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    const controller = new AbortController();
    fetch(`/api/principal/class-attendance?classId=${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAttendance(d as { rollup: Record<string, unknown>; roster: Array<Record<string, unknown>> }))
      .catch(() => {});
    return () => controller.abort();
  }, [id]);

  const rollup = attendance?.rollup ?? null;
  const enrolled = Number(rollup?.enrolled ?? 0);
  const present = Number(rollup?.present ?? 0);
  const absent = Number(rollup?.absent ?? 0);
  const pct = rollup?.pct != null ? Number(rollup.pct) : null;

  return (
    <div className="space-y-4">
      {teacher && (
        <RecordSection label="Class teacher">
          <a href={`/record/user/${teacher}`} className="text-xs font-medium text-text-primary hover:underline">
            Open teacher record →
          </a>
        </RecordSection>
      )}
      <RecordSection label="Today's attendance" empty="No attendance recorded for this class yet.">
        {rollup ? (
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="text-lg font-bold tabular-nums text-text-primary">{enrolled}</div>
                <div className="text-[10px] uppercase text-text-muted">Enrolled</div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-action-success">{present}</div>
                <div className="text-[10px] uppercase text-text-muted">Present</div>
              </div>
              <div>
                <div className="text-lg font-bold tabular-nums text-action-danger">{absent}</div>
                <div className="text-[10px] uppercase text-text-muted">Absent</div>
              </div>
              <div>
                <div className={`text-lg font-bold tabular-nums ${pct != null && pct < 60 ? "text-action-danger" : "text-text-primary"}`}>
                  {pct != null ? `${pct}%` : "—"}
                </div>
                <div className="text-[10px] uppercase text-text-muted">Attendance</div>
              </div>
            </div>
            {attendance && attendance.roster.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-border/50">
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-left text-[9px] uppercase tracking-wide text-text-muted border-b border-border sticky top-0 bg-bg-surface">
                      <th className="px-2 py-1">Student</th>
                      <th className="px-2 py-1">Roll</th>
                      <th className="px-2 py-1">Status</th>
                      <th className="px-2 py-1 text-right">Time in</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendance.roster.slice(0, 30).map((s, i) => (
                      <tr key={i} className="border-b border-border/30">
                        <td className="px-2 py-1 text-text-primary">{String(s.student_name)}</td>
                        <td className="px-2 py-1 font-mono text-text-muted">{String(s.roll ?? "—")}</td>
                        <td className="px-2 py-1">
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                            s.status === "PRESENT" ? "bg-emerald-500/15 text-emerald-400" :
                            s.status === "ABSENT" ? "bg-rose-500/15 text-rose-400" :
                            "bg-amber-500/15 text-amber-400"
                          }`}>
                            {String(s.status ?? "—")}
                          </span>
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-text-muted">{s.time_in ? String(s.time_in).slice(11, 16) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-text-muted">Loading attendance…</p>
        )}
      </RecordSection>
    </div>
  );
}


// ── generic body for record types without a dedicated body ───────────────────
// Renders the record's fields as a key-value grid so any fetched record
// (maintenance, shift, webhook, notification, department, incident,
// permission, …) shows its real data instead of a placeholder.
function GenericRecordBody({ record, recordType }: { record: Record<string, unknown>; recordType: string }) {
  // Pick the most meaningful fields to show (skip internal/noise keys).
  const skip = new Set(["id", "created_at", "updated_at", "uuid", "__typename"]);
  const entries = Object.entries(record).filter(
    ([k, v]) => !skip.has(k) && v != null && typeof v !== "object",
  );
  const display = entries.slice(0, 12);
  return (
    <section className="rounded-xl border border-border bg-bg-surface p-4 text-sm">
      <div className="mb-2 text-xs uppercase tracking-wide text-text-muted">{recordType} details</div>
      {display.length === 0 ? (
        <p className="text-xs text-text-muted">No fields to display.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
          {display.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 border-b border-border/40 pb-1.5">
              <span className="text-[11px] uppercase tracking-wide text-text-muted">{k.replace(/_/g, " ")}</span>
              <span className="font-mono text-xs text-text-primary text-right break-all max-w-[60%]">{String(v)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
