"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { getAuthHeaders, cn } from "@/lib/utils";
import { useResolvedParams } from "@/hooks/useResolvedParams";
import {
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  FACULTY_PAGE_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyStatCard,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

/**
 * /faculty/attendance/live/[id] — Session details: exactly who's in / out.
 *
 * Full roster for a live or closed session, per-student status (present on
 * line / present counted in-room / present added offline / absent /
 * unconfirmed), proof photo, online pool + offline additions, and manual
 * mark controls so faculty can set the final "in / out" record per student.
 *
 * While the session is open the roster auto-refreshes every 8s, so online
 * confirmations and offline adds appear without a manual reload.
 */

type Status =
  | "present_online"
  | "present_offline"
  | "present_counted"
  | "present_verified"
  | "absent"
  | "unconfirmed";
interface RosterEntry {
  studentId: string;
  name: string;
  roll: string;
  status: Status;
  note?: string;
}
interface Confirm {
  studentId: string;
  name: string;
  roll: string;
  confirmedAt: string;
}
interface Offline {
  studentId: string;
  name: string;
  roll: string;
  reason: string;
  addedBy: string;
  addedAt: string;
}
interface Session {
  id: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  status: "open" | "closed";
  physicalCount: number;
  onlinePool: Confirm[];
  offlineAdded: Offline[];
  roster: RosterEntry[];
  photo?: string;
  openedAt: string;
  closedAt?: string;
  finalCount?: number;
  notes?: string;
}

async function api(
  action: string,
  sessionId: string,
  body: Record<string, unknown>,
) {
  const res = await fetch("/api/faculty/attendance/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ action, sessionId, ...body }),
  });
  return res.json();
}

async function loadSession(sid: string): Promise<Session | null> {
  const res = await fetch(
    `/api/faculty/attendance/session?id=${encodeURIComponent(sid)}`,
    { headers: getAuthHeaders() },
  );
  const j = await res.json().catch(() => null);
  return j?.success ? (j.data as Session) : null;
}

const STATUS_META: Record<
  Status,
  { label: string; className: string } | null
> = {
  present_online: {
    label: "Present (online)",
    className:
      "border-action-success/30 bg-action-success/10 text-action-success",
  },
  present_offline: {
    label: "Present (added)",
    className:
      "border-action-success/30 bg-action-success/10 text-action-success",
  },
  present_counted: {
    label: "Present (counted)",
    className:
      "border-action-success/30 bg-action-success/10 text-action-success",
  },
  present_verified: {
    label: "Verified by faculty",
    className:
      "border-action-success/40 bg-action-success/15 text-action-success font-medium",
  },
  absent: {
    label: "Absent",
    className: "border-action-danger/30 bg-action-danger/10 text-action-danger",
  },
  unconfirmed: null,
};

type Filter = "all" | "present" | "absent" | "unconfirmed";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "present", label: "Present" },
  { id: "absent", label: "Absent" },
  { id: "unconfirmed", label: "Unconfirmed" },
];

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

export default function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = useResolvedParams(params);
  const sessionId = p?.id;
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [notes, setNotes] = useState("");
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  /** In-flight optimistic marks: studentId → the status the UI showed before
   *  the tap. The 8s poller and any server round-trip must never clobber a
   *  row while its mutation is still pending (server twin, per the
   *  optimistic-update pattern). */
  const inFlight = useRef<Map<string, Status>>(new Map());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const s = await loadSession(sessionId!);
      if (s) {
        // If any marks are still in flight, reconcile the pulled roster with
        // the pending optimistic statuses so the poller cannot roll back a
        // tap the user just made.
        if (inFlight.current.size > 0) {
          for (const [sid, pending] of inFlight.current) {
            const entry = s.roster.find((r) => r.studentId === sid);
            if (entry) entry.status = pending;
          }
        }
        setSession(s);
        setNotes((n) => n || s.notes || "");
        setRefreshedAt(new Date());
        setErr(null);
      }
    } catch (error) {
      setErr(errorMessage(error, "Could not refresh the session."));
    }
  }, [sessionId]);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (!session || session.status !== "open") return;
    timer.current = setInterval(() => {
      // A tap that's still in flight must not be rolled back by the poller;
      // the reconciling refresh() applies pending optimistic statuses.
      void refresh();
    }, 8_000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [session?.status, refresh]);

  const mark = async (sid: string, status: Status, note?: string) => {
    setBusy(sid);
    setErr(null);
    // Optimistic: capture the pre-tap status for rollback, flip the row
    // INSTANTLY (the counters follow in the same render), and fire the API in
    // the background. On failure, roll the row back and surface the error.
    const priorStatus: Status | undefined =
      session?.roster.find((r) => r.studentId === sid)?.status;
    inFlight.current.set(sid, status);
    setSession((s) => {
      if (!s) return s;
      return {
        ...s,
        roster: s.roster.map((entry) =>
          entry.studentId === sid
            ? { ...entry, status, ...(note ? { note } : {}) }
            : entry,
        ),
      };
    });
    try {
      const r = await api("mark", sessionId!, { studentId: sid, status, note });
      if (!r.success) throw new Error(r.error ?? "Failed to mark");
      // Success: the server now holds the new value; clear the pending marker
      // so subsequent polls can clobber it normally.
      inFlight.current.delete(sid);
    } catch (error) {
      // Roll back to the pre-tap status.
      inFlight.current.delete(sid);
      if (priorStatus !== undefined) {
        setSession((s) => {
          if (!s) return s;
          return {
            ...s,
            roster: s.roster.map((entry) =>
              entry.studentId === sid
                ? { ...entry, status: priorStatus, note: undefined }
                : entry,
            ),
          };
        });
      }
      setErr(errorMessage(error, "Could not update the student."));
    } finally {
      setBusy(null);
    }
  };

  const markRemaining = async (status: "present_counted" | "absent") => {
    setBusy(`remaining-${status}`);
    setErr(null);
    // Optimistic: flip every unconfirmed row now; the API runs in the
    // background and reconciles on the next refresh.
    setSession((s) => {
      if (!s) return s;
      return {
        ...s,
        roster: s.roster.map((entry) =>
          entry.status === "unconfirmed" ? { ...entry, status } : entry,
        ),
      };
    });
    try {
      const r = await api("mark-remaining", sessionId!, { status });
      if (!r.success) throw new Error(r.error ?? "Failed to update roster");
      await refresh();
    } catch (error) {
      setErr(errorMessage(error, "Could not update the roster."));
      await refresh().catch(() => {});
    } finally {
      setBusy(null);
    }
  };

  const removeOffline = async (studentId: string) => {
    setBusy(`rm-${studentId}`);
    setErr(null);
    try {
      const r = await api("remove-offline", sessionId!, { studentId });
      if (!r.success) throw new Error(r.error ?? "Could not undo the addition");
      await refresh();
    } catch (error) {
      setErr(errorMessage(error, "Could not undo the offline addition."));
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    if (!session) return;
    setBusy("verify");
    setErr(null);
    // Optimistic preview: what `verify` will do server-side (present_* →
    // present_verified, unconfirmed → absent) — so the roster flips the
    // instant the faculty taps, before the round-trip.
    setSession((s) => {
      if (!s) return s;
      return {
        ...s,
        roster: s.roster.map((entry) =>
          entry.status === "unconfirmed"
            ? { ...entry, status: "absent", note: "Not confirmed when the session was finalized" }
            : entry.status.startsWith("present_")
              ? { ...entry, status: "present_verified" }
              : entry,
        ),
      };
    });
    try {
      const r = await api("verify", sessionId!, {});
      if (!r.success) throw new Error(r.error ?? "Failed to verify roster");
      await refresh();
    } catch (error) {
      // Roll back the optimistic preview on failure.
      await refresh().catch(() => {});
      setErr(errorMessage(error, "Could not verify the roster."));
    } finally {
      setBusy(null);
    }
  };

  const close = async () => {
    if (!session) return;
    setBusy("close");
    setErr(null);
    setNotice(null);
    try {
      const r = await api("close", sessionId!, { notes });
      if (!r.success) {
        // 409 ROSTER_NOT_VERIFIED → surface a clear "verify first" error.
        if (r.code === "ROSTER_NOT_VERIFIED") {
          setErr(r.error ?? "Verify the roster before closing.");
        } else {
          throw new Error(r.error ?? "Failed to close");
        }
        return;
      }
      const data = r.data as Session & {
        persisted?: number;
        persistenceWarning?: string | null;
      };
      setSession(data);
      setNotice(
        data.persistenceWarning
          ? `Session closed, but the attendance register could not be updated: ${data.persistenceWarning}`
          : `Session closed. ${data.persisted ?? 0} attendance record(s) saved to the register.`,
      );
    } catch (error) {
      setErr(errorMessage(error, "Could not close the session."));
    } finally {
      setBusy(null);
    }
  };

  const roster = session?.roster ?? [];
  const presentCount = roster.filter((r) => r.status.startsWith("present_")).length;
  const absentCount = roster.filter((r) => r.status === "absent").length;
  const unconfirmedCount = roster.filter((r) => r.status === "unconfirmed").length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster.filter((r) => {
      if (filter === "present" && !r.status.startsWith("present_")) return false;
      if (filter === "absent" && r.status !== "absent") return false;
      if (filter === "unconfirmed" && r.status !== "unconfirmed") return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) || r.roll.toLowerCase().includes(q)
      );
    });
  }, [roster, query, filter]);

  if (loading) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyCard>
          <FacultyInlineLoading label="Loading session…" />
        </FacultyCard>
      </div>
    );
  }

  if (!session) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyCard>
          <div className="space-y-3 py-4 text-center">
            <h1 className="text-base font-semibold text-text-primary">
              Session not found
            </h1>
            {err && <FacultyAlert tone="danger">{err}</FacultyAlert>}
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href="/faculty/attendance/live"
                className={facultyButtonClass("primary", "md")}
              >
                Back to live sessions
              </Link>
              <Link
                href="/faculty/attendance"
                className={facultyButtonClass("secondary", "md")}
              >
                Attendance hub
              </Link>
            </div>
          </div>
        </FacultyCard>
      </div>
    );
  }

  const counts: { id: Filter; value: number }[] = [
    { id: "all", value: roster.length },
    { id: "present", value: presentCount },
    { id: "absent", value: absentCount },
    { id: "unconfirmed", value: unconfirmedCount },
  ];

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Attendance", href: "/faculty/attendance" },
          { label: "Live", href: "/faculty/attendance/live" },
          { label: `${session.classLabel} · P${session.periodNo}` },
        ]}
      />

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
              {session.classLabel} · Period {session.periodNo}
              {session.subjectCode ? ` · ${session.subjectCode}` : ""}
            </h1>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                session.status === "open"
                  ? "border-action-success/30 bg-action-success/10 text-action-success"
                  : "border-border bg-bg-elevated text-text-muted",
              )}
            >
              {session.status === "open" ? "Live" : "Closed"}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            {session.hall || "Room TBA"} · session {session.id}
            {refreshedAt
              ? ` · updated ${refreshedAt.toLocaleTimeString()}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className={facultyButtonClass("secondary", "md")}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh
          </button>
          <Link
            href="/faculty/attendance"
            className={facultyButtonClass("secondary", "md")}
          >
            Attendance hub
          </Link>
        </div>
      </header>

      {notice && <FacultyAlert tone="success">{notice}</FacultyAlert>}
      {err && <FacultyAlert tone="danger">{err}</FacultyAlert>}

      {/* Session identity */}
      <FacultyCard title="Session details">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-text-secondary">Class</dt>
            <dd className="mt-0.5 font-medium text-text-primary">
              {session.classLabel}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Subject</dt>
            <dd className="mt-0.5 font-medium text-text-primary">
              {session.subjectCode || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Hall / room</dt>
            <dd className="mt-0.5 font-medium text-text-primary">
              {session.hall || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Opened</dt>
            <dd className="mt-0.5 font-medium text-text-primary">
              {new Date(session.openedAt).toLocaleString()}
            </dd>
          </div>
          {session.closedAt && (
            <div>
              <dt className="text-xs text-text-secondary">Closed</dt>
              <dd className="mt-0.5 font-medium text-text-primary">
                {new Date(session.closedAt).toLocaleString()}
              </dd>
            </div>
          )}
          {session.finalCount != null && (
            <div>
              <dt className="text-xs text-text-secondary">Final count</dt>
              <dd className="mt-0.5 font-medium text-text-primary">
                {session.finalCount}
              </dd>
            </div>
          )}
        </dl>
      </FacultyCard>

      {/* Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <FacultyStatCard label="Present" value={presentCount} tone="success" />
        <FacultyStatCard label="Absent" value={absentCount} tone="danger" />
        <FacultyStatCard
          label="Unconfirmed"
          value={unconfirmedCount}
          tone="warning"
        />
        <FacultyStatCard label="Total expected" value={roster.length} />
      </div>

      {/* Proof photo — only render when present, no empty card */}
      {session.photo && (
        <FacultyCard title="Proof photo" icon={Camera}>
          <img
            src={session.photo}
            alt="Proof photo for this attendance session"
            className="max-h-64 max-w-full rounded-lg border border-border object-contain"
          />
        </FacultyCard>
      )}

      {/* Roster: who's in / out */}
      <FacultyCard
        title={`Roster (${roster.length})`}
        icon={Users}
        flush
        action={
          session.status === "open" && unconfirmedCount > 0 ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void markRemaining("present_counted")}
                disabled={busy === "remaining-present_counted"}
                className={facultyButtonClass("success", "md")}
              >
                {busy === "remaining-present_counted" ? (
                  <Loader2
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                )}
                Mark remaining present
              </button>
              <button
                type="button"
                onClick={() => void markRemaining("absent")}
                disabled={busy === "remaining-absent"}
                className={facultyButtonClass("danger", "md")}
              >
                {busy === "remaining-absent" ? (
                  <Loader2
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : (
                  <X className="size-4" aria-hidden="true" />
                )}
                Mark remaining absent
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search roster</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or roll…"
                className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              />
            </label>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter roster by status"
            >
              {FILTERS.map((f) => {
                const active = filter === f.id;
                const count = counts.find((c) => c.id === f.id)?.value ?? 0;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                      active
                        ? "border-action-primary bg-action-primary text-white"
                        : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                    )}
                  >
                    {f.label} {count}
                  </button>
                );
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
              No students match this search or filter.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((r) => {
                const st = STATUS_META[r.status];
                const rowBusy = busy === r.studentId;
                return (
                  <li
                    key={r.studentId}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-words text-sm font-semibold text-text-primary">
                          {r.name}
                        </span>
                        <span className="font-mono text-xs text-text-muted">
                          {r.roll}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                            st
                              ? st.className
                              : "border-border bg-bg-elevated text-text-secondary",
                          )}
                        >
                          {st ? st.label : "Unconfirmed"}
                        </span>
                        {r.note && (
                          <span className="text-[11px] text-text-muted">
                            {r.note}
                          </span>
                        )}
                      </div>
                    </div>
                    {session.status === "open" && (
                      <div
                        className="grid shrink-0 grid-cols-2 gap-2 sm:flex"
                        role="group"
                        aria-label={`Mark attendance for ${r.name}`}
                      >
                        <button
                          type="button"
                          onClick={() => void mark(r.studentId, "present_counted")}
                          disabled={rowBusy}
                          className={facultyButtonClass("success", "md")}
                        >
                          {rowBusy ? (
                            <Loader2
                              className="size-4 animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                          ) : null}
                          Present
                        </button>
                        <button
                          type="button"
                          onClick={() => void mark(r.studentId, "absent")}
                          disabled={rowBusy}
                          className={facultyButtonClass("danger", "md")}
                        >
                          {rowBusy ? (
                            <Loader2
                              className="size-4 animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                          ) : null}
                          Absent
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </FacultyCard>

      {/* Verify & confirm — faculty eyeballs the room, locks the tally, then
          closes. The close button is gated on this step so no student is
          silently auto-marked absent without an explicit faculty decision. */}
      {session.status === "open" && (
        <FacultyCard
          title="Verify & confirm"
          icon={CheckCircle2}
          action={
            <button
              type="button"
              onClick={() => void verify()}
              disabled={busy === "verify"}
              className={facultyButtonClass("success", "md")}
            >
              {busy === "verify" ? (
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              )}
              Verify roster
            </button>
          }
        >
          <p className="text-sm text-text-secondary">
            Students confirmed online or added offline are ready. Count the
            room, then press{" "}
            <strong className="text-text-primary">Verify roster</strong> to lock
            the tally: everyone present gets marked{" "}
            <em>Verified by faculty</em>, and anyone still unconfirmed is marked
            absent. After that you can close &amp; finalize.
          </p>
          {unconfirmedCount > 0 && (
            <p className="mt-2 rounded-lg border border-action-warning/30 bg-action-warning/10 px-3 py-2 text-xs text-text-secondary">
              {unconfirmedCount} student(s) still unconfirmed — they will be
              marked absent on verify.
            </p>
          )}
          {presentCount > 0 && (
            <p className="mt-2 text-xs text-text-muted">
              {presentCount} present so far · {session.onlinePool.length}{" "}
              online · {session.offlineAdded.length} offline
            </p>
          )}
        </FacultyCard>
      )}

      {/* Online pool */}
      <FacultyCard
        title={`Online pool (${session.onlinePool.length}) — confirmed themselves`}
        icon={CheckCircle2}
      >
        {session.onlinePool.length === 0 ? (
          <p className="text-sm text-text-secondary">None confirmed online.</p>
        ) : (
          <ul className="divide-y divide-border">
            {session.onlinePool.map((c) => (
              <li
                key={c.studentId}
                className="flex flex-col gap-0.5 py-2 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0 break-words text-text-primary">
                  {c.name}{" "}
                  <span className="text-xs text-text-secondary">({c.roll})</span>
                </span>
                <span className="text-xs text-text-muted">
                  {new Date(c.confirmedAt).toLocaleTimeString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </FacultyCard>

      {/* Offline added */}
      <FacultyCard
        title={`Added offline (${session.offlineAdded.length}) — couldn't join online`}
        icon={Upload}
      >
        {session.offlineAdded.length === 0 ? (
          <p className="text-sm text-text-secondary">None added offline.</p>
        ) : (
          <ul className="divide-y divide-border">
            {session.offlineAdded.map((o) => {
              const removeBusy = busy === `rm-${o.studentId}`;
              return (
                <li
                  key={o.studentId}
                  className="flex flex-col gap-2 py-2 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="break-words text-text-primary">
                      {o.name}{" "}
                      <span className="text-xs text-text-secondary">
                        ({o.roll})
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-text-muted">
                      {o.reason} · by {o.addedBy}
                    </div>
                  </div>
                  {session.status === "open" && (
                    <button
                      type="button"
                      onClick={() => void removeOffline(o.studentId)}
                      disabled={removeBusy}
                      className={facultyButtonClass(
                        "ghost",
                        "md",
                        "shrink-0 self-start sm:self-auto",
                      )}
                    >
                      {removeBusy ? (
                        <Loader2
                          className="size-4 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                      ) : (
                        <X className="size-4" aria-hidden="true" />
                      )}
                      Undo
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </FacultyCard>

      {/* Notes — saved when the session is finalized */}
      {session.status === "open" && (
        <FacultyCard title="Session notes (saved on finalize)">
          <label className="block text-xs font-semibold text-text-secondary">
            Optional note for this session
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note for this session…"
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            />
          </label>
        </FacultyCard>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
        {session.status === "open" && (
          <button
            type="button"
            onClick={() => void close()}
            disabled={busy === "close"}
            title={
              unconfirmedCount > 0
                ? "Verify the roster first — unconfirmed students will be marked absent on verify."
                : undefined
            }
            className={facultyButtonClass(
              "primary",
              "md",
              unconfirmedCount > 0 ? "w-full opacity-70 sm:w-auto" : "w-full sm:w-auto",
            )}
          >
            {busy === "close" ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            )}
            {unconfirmedCount > 0 ? "Close &amp; finalize (verify first)" : "Close &amp; finalize"}
          </button>
        )}
        <Link
          href="/faculty/attendance/live"
          className={facultyButtonClass("secondary", "md", "w-full sm:w-auto")}
        >
          New session
        </Link>
        <Link
          href="/faculty/attendance"
          className={facultyButtonClass("ghost", "md", "w-full sm:w-auto")}
        >
          Attendance hub
        </Link>
      </div>

      <DrillDownNav links={[{ href: "/faculty", label: "Home" }]} />
    </div>
  );
}
