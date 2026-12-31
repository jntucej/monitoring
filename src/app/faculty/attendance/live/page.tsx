"use client";

/**
 * /faculty/attendance/live — Live Attendance Session (faculty).
 *
 * Flow:
 *   1. Pick one of your real classes (or type a custom class if none are
 *      assigned yet) and open a session.
 *   2. Students confirm from their dashboard ("I'm here").
 *   3. Count the room, add anyone who couldn't join online (faculty/CR),
 *      undo mistakes, then close & finalize.
 *
 * The screen auto-refreshes every 8s while the session is open, so student
 * confirmations appear without a manual reload.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getAuthHeaders } from "@/lib/utils";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useAuthStore } from "@/stores/authStore";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  FACULTY_PAGE_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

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
interface RosterEntry {
  studentId: string;
  name: string;
  roll: string;
  status: string;
  note?: string;
}
interface Session {
  id: string;
  classId: string;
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
  finalCount?: number;
  closedAt?: string;
  notes?: string;
}

async function api(action: string, body: Record<string, unknown>) {
  const res = await fetch("/api/faculty/attendance/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ action, ...body }),
  });
  return res.json();
}

async function loadSession(id: string): Promise<Session | null> {
  const res = await fetch(
    `/api/faculty/attendance/session?id=${encodeURIComponent(id)}`,
    {
      headers: getAuthHeaders(),
    },
  );
  const j = await res.json().catch(() => null);
  return j?.success ? (j.data as Session) : null;
}

const PRESENT = new Set(["present_online", "present_offline", "present_counted", "present_verified"]);

const FIELD_CLASS =
  "mt-1 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring";

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

export default function LiveAttendancePage() {
  return (
    <React.Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyCard>
            <FacultyInlineLoading label="Loading live attendance…" />
          </FacultyCard>
        </div>
      }
    >
      <LiveAttendanceInner />
    </React.Suspense>
  );
}

function LiveAttendanceInner() {
  const { focusOptions } = useMyClassesFocus();
  const authUser = useAuthStore((s) => s.user);
  const search = useSearchParams();

  // Class + period can arrive from the period detail page
  // (/faculty/periods/:n?classId=...&periodNo=...).
  const [classId, setClassId] = useState<string>(() => search.get("classId") ?? "");
  const [classLabel, setClassLabel] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [hall, setHall] = useState("");
  const [periodNo, setPeriodNo] = useState(
    () => Number(search.get("periodNo")) || 1,
  );

  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // offline-add form
  const [offId, setOffId] = useState("");
  const [offName, setOffName] = useState("");
  const [offRoll, setOffRoll] = useState("");
  const [offReason, setOffReason] = useState("Unable to join online");
  const [offBy, setOffBy] = useState("faculty");

  // Default the form to the first real class once the scope resolves, or
  // hydrate the label/subject/hall for a class that arrived via the URL.
  useEffect(() => {
    if (focusOptions.length === 0) return;
    if (!classId) {
      const first = focusOptions[0];
      setClassId(first.classId);
      setClassLabel(first.className);
      setSubjectCode(first.subjects[0] ?? "");
      setHall(first.room ?? "");
      return;
    }
    if (!classLabel) {
      const opt = focusOptions.find((o) => o.classId === classId);
      if (opt) {
        setClassLabel(opt.className);
        setSubjectCode(opt.subjects[0] ?? "");
        setHall(opt.room ?? "");
      }
    }
  }, [focusOptions, classId, classLabel]);

  const selected = useMemo(
    () => focusOptions.find((o) => o.classId === classId) ?? null,
    [focusOptions, classId],
  );

  const refresh = useCallback(async (id: string) => {
    const s = await loadSession(id);
    if (s) {
      setSession(s);
      setRefreshedAt(new Date());
    }
  }, []);

  // Poll the open session so student confirmations land live.
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (!session || session.status !== "open") return;
    timer.current = setInterval(() => void refresh(session.id), 8_000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [session, refresh]);

  const start = async () => {
    if (!classLabel.trim()) {
      setErr("Pick or type a class first.");
      return;
    }
    setBusy("start");
    setErr(null);
    try {
      // Load the real class roster so the live session tracks actual students
      // instead of the built-in demo names. The endpoint enforces the same
      // class-scope guard as the attendance writers.
      let students: Array<{ studentId: string; name: string; roll: string }> = [];
      if (classId) {
        try {
          const rr = await fetch(
            `/api/faculty/my-class/${encodeURIComponent(classId)}`,
            { headers: getAuthHeaders() },
          );
          const rj = await rr.json().catch(() => null);
          const list = rj?.success ? rj.data?.students ?? [] : [];
          students = (list as Array<{ id?: string; name?: string; roll?: string }>)
            .filter((s) => Boolean(s?.id))
            .map((s) => ({
              studentId: String(s.id),
              name: s.name ?? "",
              roll: s.roll ?? "",
            }));
        } catch {
          // Fall back to the server's default roster if the class roster is
          // unavailable (e.g. an ad-hoc custom class).
        }
      }
      const r = await api("start", {
        classId,
        classLabel: classLabel.trim(),
        subjectCode: subjectCode.trim(),
        hall: hall.trim(),
        periodNo,
        facultyId: authUser?.id ?? "u-faculty",
        students,
      });
      if (!r.success) throw new Error(r.error ?? "Failed to start");
      setSession(r.data as Session);
      setRefreshedAt(new Date());
    } catch (e) {
      setErr(errorMessage(e, "Could not start the session."));
    } finally {
      setBusy(null);
    }
  };

  const updateCount = async (n: number) => {
    if (!session) return;
    const nextCount = Math.max(0, n);
    setSession((s) => (s ? { ...s, physicalCount: nextCount } : s));
    try {
      const r = await api("count", { sessionId: session.id, count: nextCount });
      if (!r.success) throw new Error(r.error ?? "Could not update room count");
      setSession((s) =>
        s ? { ...s, physicalCount: r.data.physicalCount as number } : s,
      );
    } catch (e) {
      setErr(errorMessage(e, "Could not update room count."));
      await refresh(session.id);
    }
  };

  const addOffline = async () => {
    if (!session || !offId.trim()) return;
    setBusy("add");
    setErr(null);
    try {
      const r = await api("add-offline", {
        sessionId: session.id,
        studentId: offId.trim(),
        name: offName.trim() || offId.trim(),
        roll: offRoll.trim(),
        reason: offReason,
        addedBy: offBy,
      });
      if (!r.success) throw new Error(r.error ?? "Failed to add");
      await refresh(session.id);
      setOffId("");
      setOffName("");
      setOffRoll("");
    } catch (e) {
      setErr(errorMessage(e, "Could not add the offline student."));
    } finally {
      setBusy(null);
    }
  };

  const removeOffline = async (studentId: string) => {
    if (!session) return;
    setBusy(`rm-${studentId}`);
    setErr(null);
    try {
      const r = await api("remove-offline", { sessionId: session.id, studentId });
      if (!r.success) throw new Error(r.error ?? "Failed to undo offline addition");
      await refresh(session.id);
    } catch (e) {
      setErr(errorMessage(e, "Could not undo the offline addition."));
    } finally {
      setBusy(null);
    }
  };

  const close = async () => {
    if (!session) return;
    setBusy("close");
    setErr(null);
    try {
      const r = await api("close", { sessionId: session.id });
      if (!r.success) throw new Error(r.error ?? "Failed to close");
      setSession(r.data as Session);
    } catch (e) {
      setErr(errorMessage(e, "Could not close the session."));
    } finally {
      setBusy(null);
    }
  };

  const onlineTotal = session?.onlinePool.length ?? 0;
  const offlineTotal = session?.offlineAdded.length ?? 0;
  const identified = onlineTotal + offlineTotal;
  const roster = session?.roster ?? [];
  const presented = roster.filter((r) => PRESENT.has(r.status)).length;
  const absent = roster.filter((r) => r.status === "absent").length;
  const unaccounted = roster.filter((r) => r.status === "unconfirmed").length;
  // Reconcile the room count against the authoritative roster-present count.
  // The online/offline pools are *how* students were identified; the roster is
  // who is actually marked present.
  const mismatch = session ? session.physicalCount !== presented : false;
  const remainingToMark = session
    ? Math.max(0, session.physicalCount - presented)
    : 0;

  // Roster-driven picker: students who are not already present / offline-added.
  const addable = roster.filter(
    (r) =>
      !PRESENT.has(r.status) &&
      !(session?.offlineAdded ?? []).some((o) => o.studentId === r.studentId),
  );

  const pickStudent = (sid: string) => {
    setOffId(sid);
    const stu = roster.find((r) => r.studentId === sid);
    setOffName(stu?.name ?? "");
    setOffRoll(stu?.roll ?? "");
  };

  const progressPct = roster.length
    ? Math.round(((presented + absent) / roster.length) * 100)
    : 0;

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <FacultyPageHeader
        title="Live attendance"
        subtitle={
          session
            ? `${session.classLabel} · Period ${session.periodNo} — student confirmations refresh automatically every 8 seconds.`
            : "Open a session so students can confirm presence, then reconcile the room count and finalize."
        }
        icon={Radio}
        actions={
          <>
            {session && (
              <Badge variant={session.status === "open" ? "success" : "offline"}>
                {session.status === "open" ? "LIVE" : "CLOSED"}
              </Badge>
            )}
            {session && (
              <button
                type="button"
                onClick={() => void refresh(session.id)}
                className={facultyButtonClass("secondary", "md")}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Refresh
              </button>
            )}
            <Link
              href="/faculty/attendance"
              className={facultyButtonClass("secondary", "md")}
            >
              Attendance hub
            </Link>
          </>
        }
      />

      {session && !!refreshedAt && (
        <p className="-mt-3 text-xs text-text-muted">
          Updated {refreshedAt.toLocaleTimeString()}
        </p>
      )}

      {err && <FacultyAlert tone="danger">{err}</FacultyAlert>}

      {!session && (
        <FacultyCard title="Open a session" icon={Play}>
          <div className="space-y-4">
            {focusOptions.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-text-secondary">
                  Class (your classes)
                  <select
                    value={classId}
                    onChange={(e) => {
                      const opt = focusOptions.find((o) => o.classId === e.target.value);
                      setClassId(e.target.value);
                      if (opt) {
                        setClassLabel(opt.className);
                        setSubjectCode(opt.subjects[0] ?? "");
                        setHall(opt.room ?? "");
                      }
                    }}
                    className={FIELD_CLASS}
                  >
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>
                        {o.className}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-text-secondary">
                  Subject
                  {selected && selected.subjects.length > 0 ? (
                    <select
                      value={subjectCode}
                      onChange={(e) => setSubjectCode(e.target.value)}
                      className={FIELD_CLASS}
                    >
                      {selected.subjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      value={subjectCode}
                      onChange={(e) => setSubjectCode(e.target.value)}
                      placeholder="DS"
                      className="mt-1 min-h-11"
                    />
                  )}
                </label>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-text-secondary">
                  Class
                  <Input
                    value={classLabel}
                    onChange={(e) => setClassLabel(e.target.value)}
                    placeholder="e.g. CSE-3A"
                    className="mt-1 min-h-11"
                  />
                </label>
                <label className="block text-xs font-semibold text-text-secondary">
                  Subject code
                  <Input
                    value={subjectCode}
                    onChange={(e) => setSubjectCode(e.target.value)}
                    placeholder="DS"
                    className="mt-1 min-h-11"
                  />
                </label>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-text-secondary">
                Hall / room
                <Input
                  value={hall}
                  onChange={(e) => setHall(e.target.value)}
                  placeholder="LH-201"
                  className="mt-1 min-h-11"
                />
              </label>
              <label className="block text-xs font-semibold text-text-secondary">
                Period #
                <Input
                  type="number"
                  min={1}
                  value={periodNo}
                  onChange={(e) => setPeriodNo(Number(e.target.value))}
                  className="mt-1 min-h-11"
                />
              </label>
            </div>

            <FacultyAlert tone="info">
              Opening a session immediately shows a check-in prompt on your students&rsquo;
              dashboards. No proof photo is required — add one only if you want to.
            </FacultyAlert>

            <button
              type="button"
              onClick={() => void start()}
              disabled={busy === "start"}
              className={facultyButtonClass("primary", "md", "w-full sm:w-auto")}
            >
              {busy === "start" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              Start session
            </button>
          </div>
        </FacultyCard>
      )}

      {session && (
        <>
          {/* Session identity + reconciliation */}
          <FacultyCard
            title={`${session.classLabel} · Period ${session.periodNo}${
              session.subjectCode ? ` · ${session.subjectCode}` : ""
            }`}
            description={
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {session.hall && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3" aria-hidden="true" /> {session.hall}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3" aria-hidden="true" /> {roster.length}{" "}
                  students on roster
                </span>
                <span className="break-all">session {session.id}</span>
              </span>
            }
            icon={Radio}
            action={
              <Link
                href={`/faculty/attendance/live/${session.id}`}
                className={facultyButtonClass("secondary", "md")}
              >
                Full details
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="surface-card min-w-0 bg-bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-text-secondary">
                      <Users className="size-4" aria-hidden="true" />
                    </span>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                      In room (counted)
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    aria-label="Students counted in the room"
                    value={session.physicalCount}
                    onChange={(e) => void updateCount(Number(e.target.value))}
                    disabled={session.status !== "open"}
                    className="mt-2 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-2 text-2xl font-bold tabular-nums text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:border-transparent disabled:opacity-70"
                  />
                  <p className="mt-1 text-xs text-text-muted">Tap to correct count</p>
                </div>
                <FacultyStatCard
                  label="Online confirmed"
                  value={onlineTotal}
                  tone="success"
                  helper="Students who confirmed"
                />
                <FacultyStatCard
                  label="Added offline"
                  value={offlineTotal}
                  tone="warning"
                  helper="Added by faculty / CR"
                />
                <FacultyStatCard
                  label="Present (roster)"
                  value={presented}
                  helper={`${identified} via online + offline`}
                />
              </div>

              {/* Roster progress */}
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                  <span>
                    {presented} present · {absent} absent · {unaccounted} unaccounted
                  </span>
                  <span className="tabular-nums">{progressPct}% accounted</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-bg-elevated">
                  <div
                    className="h-full rounded-full bg-action-success transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {session.status === "open" &&
                (mismatch ? (
                  <FacultyAlert tone="warning">
                    Room count ({session.physicalCount}) and present on roster (
                    {presented}) don&rsquo;t match yet.{" "}
                    {remainingToMark > 0
                      ? `${remainingToMark} student${remainingToMark === 1 ? "" : "s"} are in the room but not marked — open full details and use “Mark remaining present”.`
                      : "Check the roster for students marked present who are not in the room."}
                  </FacultyAlert>
                ) : (
                  <FacultyAlert tone="success">
                    Room count matches present on roster ({presented}). Ready to
                    finalize.
                  </FacultyAlert>
                ))}

              {session.status === "closed" && (
                <FacultyAlert tone="success">
                  Session closed · final count{" "}
                  <strong>{session.finalCount}</strong>
                  {session.closedAt
                    ? ` · ${new Date(session.closedAt).toLocaleString()}`
                    : ""}
                </FacultyAlert>
              )}
            </div>
          </FacultyCard>

          {/* Proof photo — optional, removable */}
          {session.status === "open" && (
            <FacultyCard
              title="Proof photo"
              description="Optional — skip if not needed"
              icon={Camera}
            >
              <div className="space-y-3">
                <p className="text-xs text-text-secondary">
                  Attach a photo only if you want extra proof. Attendance works fully
                  without one, and you can remove it any time before closing.
                </p>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  aria-label="Attach proof photo"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f || !session) return;
                    setBusy("photo");
                    setErr(null);
                    try {
                      const b64 = await new Promise<string>((res, rej) => {
                        const r = new FileReader();
                        r.onload = () => res(String(r.result));
                        r.onerror = () => rej(r.error);
                        r.readAsDataURL(f);
                      });
                      const r = await api("photo", { sessionId: session.id, photo: b64 });
                      if (!r.success) {
                        throw new Error(r.error ?? "Could not upload proof photo");
                      }
                      setSession((s) => (s ? { ...s, photo: b64 } : s));
                    } catch (error) {
                      setErr(errorMessage(error, "Could not update the proof photo."));
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className="block min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-secondary file:mr-3 file:min-h-9 file:rounded-md file:border-0 file:bg-action-primary file:px-3 file:text-xs file:font-semibold file:text-white"
                />
                {session.photo && (
                  <div className="flex flex-col gap-2">
                    <img
                      src={session.photo}
                      alt="Proof photo for this attendance session"
                      className="mt-1 max-h-48 max-w-full rounded-lg border border-border object-contain"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        setBusy("photo");
                        setErr(null);
                        try {
                          const r = await api("photo", {
                            sessionId: session.id,
                            photo: "",
                          });
                          if (!r.success) {
                            throw new Error(r.error ?? "Could not remove proof photo");
                          }
                          setSession((s) => (s ? { ...s, photo: undefined } : s));
                        } catch (error) {
                          setErr(errorMessage(error, "Could not remove the photo."));
                        } finally {
                          setBusy(null);
                        }
                      }}
                      disabled={busy === "photo"}
                      className={facultyButtonClass(
                        "ghost",
                        "md",
                        "self-start",
                      )}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Remove photo
                    </button>
                  </div>
                )}
              </div>
            </FacultyCard>
          )}

          {session.photo && session.status === "closed" && (
            <FacultyCard title="Proof photo" icon={Camera}>
              <img
                src={session.photo}
                alt="Proof photo for this attendance session"
                className="max-h-60 max-w-full rounded-lg border border-border object-contain"
              />
            </FacultyCard>
          )}

          {/* Online pool */}
          <FacultyCard title={`Online confirmed (${onlineTotal})`} icon={CheckCircle2}>
            {onlineTotal === 0 ? (
              <p className="text-sm text-text-secondary">
                No students confirmed yet — they&rsquo;ll appear here automatically.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {session.onlinePool.map((c) => (
                  <li
                    key={c.studentId}
                    className="flex flex-col gap-1 py-2 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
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

          {/* Offline additions with undo */}
          <FacultyCard title={`Added offline (${offlineTotal})`} icon={Plus}>
            {offlineTotal === 0 ? (
              <p className="text-sm text-text-secondary">None added.</p>
            ) : (
              <ul className="divide-y divide-border">
                {session.offlineAdded.map((o) => (
                  <li
                    key={o.studentId}
                    className="flex flex-col gap-2 py-2 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="min-w-0 break-words">
                      <span className="text-text-primary">
                        {o.name}{" "}
                        <span className="text-xs text-text-secondary">({o.roll})</span>
                      </span>
                      <span className="block text-xs text-text-muted">
                        {o.reason} · by {o.addedBy}
                      </span>
                    </span>
                    {session.status === "open" && (
                      <button
                        type="button"
                        onClick={() => void removeOffline(o.studentId)}
                        disabled={busy === `rm-${o.studentId}`}
                        aria-label={`Undo offline addition for ${o.name}`}
                        className={facultyButtonClass(
                          "ghost",
                          "md",
                          "shrink-0 self-start sm:self-auto",
                        )}
                      >
                        {busy === `rm-${o.studentId}` ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Trash2 className="size-4" aria-hidden="true" />
                        )}
                        Undo
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </FacultyCard>

          {/* Add offline student */}
          {session.status === "open" && (
            <FacultyCard
              title="Add a student who couldn't join online"
              icon={Plus}
            >
              <div className="space-y-3">
                {addable.length > 0 ? (
                  <label className="block text-xs font-semibold text-text-secondary">
                    Pick from roster
                    <select
                      value={offId}
                      onChange={(e) => pickStudent(e.target.value)}
                      className={FIELD_CLASS}
                    >
                      <option value="">Select a student…</option>
                      {addable.map((r) => (
                        <option key={r.studentId} value={r.studentId}>
                          {r.name} · {r.roll}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      placeholder="Student ID"
                      aria-label="Student ID"
                      value={offId}
                      onChange={(e) => setOffId(e.target.value)}
                      className="min-h-11"
                    />
                    <Input
                      placeholder="Name"
                      aria-label="Student name"
                      value={offName}
                      onChange={(e) => setOffName(e.target.value)}
                      className="min-h-11"
                    />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-text-secondary">
                    Roll no.
                    <Input
                      value={offRoll}
                      onChange={(e) => setOffRoll(e.target.value)}
                      placeholder="Roll number"
                      className="mt-1 min-h-11"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-text-secondary">
                    Reason
                    <Input
                      value={offReason}
                      onChange={(e) => setOffReason(e.target.value)}
                      placeholder="Unable to join online"
                      className="mt-1 min-h-11"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                  <label className="block text-xs font-semibold text-text-secondary">
                    Added by
                    <select
                      value={offBy}
                      onChange={(e) => setOffBy(e.target.value)}
                      className={FIELD_CLASS}
                    >
                      <option value="faculty">Added by faculty</option>
                      <option value="cr">Added by Class Representative</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void addOffline()}
                    disabled={busy === "add" || !offId.trim()}
                    className={facultyButtonClass(
                      "primary",
                      "md",
                      "w-full sm:w-auto",
                    )}
                  >
                    {busy === "add" ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="size-4" aria-hidden="true" />
                    )}
                    Add offline
                  </button>
                </div>
              </div>
            </FacultyCard>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {session.status === "open" && (
              <button
                type="button"
                onClick={() => void close()}
                disabled={busy === "close"}
                className={facultyButtonClass("danger", "md", "w-full sm:w-auto")}
              >
                {busy === "close" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <X className="size-4" aria-hidden="true" />
                )}
                Close &amp; finalize
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setErr(null);
              }}
              className={facultyButtonClass("ghost", "md", "w-full sm:w-auto")}
            >
              New session
            </button>
          </div>
        </>
      )}

      {!session && (
        <div className="flex flex-wrap gap-2">
          <Link
            href="/faculty/attendance/take"
            className={facultyButtonClass("secondary", "md")}
          >
            Take attendance instead
          </Link>
        </div>
      )}
    </div>
  );
}
