"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getAuthHeaders } from "@/lib/utils";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useAuthStore } from "@/stores/authStore";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from "lucide-react";

interface Confirm { studentId: string; name: string; roll: string; confirmedAt: string; }
interface Offline { studentId: string; name: string; roll: string; reason: string; addedBy: string; addedAt: string; }
interface RosterEntry { studentId: string; name: string; roll: string; status: string; note?: string; }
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
  const res = await fetch(`/api/faculty/attendance/session?id=${encodeURIComponent(id)}`, {
    headers: getAuthHeaders(),
  });
  const j = await res.json().catch(() => null);
  return j?.success ? (j.data as Session) : null;
}

const PRESENT = new Set(["present_online", "present_offline", "present_counted"]);

export default function LiveAttendancePage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading live attendance…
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
  const [periodNo, setPeriodNo] = useState(() => Number(search.get("periodNo")) || 1);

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
    [focusOptions, classId]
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
  }, [session?.id, session?.status, refresh]);

  const start = async () => {
    if (!classLabel.trim()) { setErr("Pick or type a class first."); return; }
    setBusy("start"); setErr(null);
    try {
      // Load the real class roster so the live session tracks actual students
      // instead of the built-in demo names. The endpoint enforces the same
      // class-scope guard as the attendance writers.
      let students: Array<{ studentId: string; name: string; roll: string }> = [];
      if (classId) {
        try {
          const rr = await fetch(`/api/faculty/my-class/${encodeURIComponent(classId)}`, {
            headers: getAuthHeaders(),
          });
          const rj = await rr.json().catch(() => null);
          const list = rj?.success ? (rj.data?.students ?? []) : [];
          students = (list as Array<{ id?: string; name?: string; roll?: string }>)
            .filter((s) => Boolean(s?.id))
            .map((s) => ({ studentId: String(s.id), name: s.name ?? "", roll: s.roll ?? "" }));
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
    } catch (e) { setErr(String(e)); }
    finally { setBusy(null); }
  };

  const updateCount = async (n: number) => {
    if (!session) return;
    setSession((s) => (s ? { ...s, physicalCount: Math.max(0, n) } : s));
    const r = await api("count", { sessionId: session.id, count: n });
    if (r.success) setSession((s) => (s ? { ...s, physicalCount: r.data.physicalCount } : s));
  };

  const addOffline = async () => {
    if (!session || !offId.trim()) return;
    setBusy("add"); setErr(null);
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
      setOffId(""); setOffName(""); setOffRoll("");
    } catch (e) { setErr(String(e)); }
    finally { setBusy(null); }
  };

  const removeOffline = async (studentId: string) => {
    if (!session) return;
    setBusy(`rm-${studentId}`);
    try {
      const r = await api("remove-offline", { sessionId: session.id, studentId });
      if (r.success) await refresh(session.id);
    } finally { setBusy(null); }
  };

  const close = async () => {
    if (!session) return;
    setBusy("close"); setErr(null);
    try {
      const r = await api("close", { sessionId: session.id });
      if (!r.success) throw new Error(r.error ?? "Failed to close");
      setSession(r.data as Session);
    } catch (e) { setErr(String(e)); }
    finally { setBusy(null); }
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
  const remainingToMark = session ? Math.max(0, session.physicalCount - presented) : 0;

  // Roster-driven picker: students who are not already present / offline-added.
  const addable = roster.filter(
    (r) =>
      !PRESENT.has(r.status) &&
      !(session?.offlineAdded ?? []).some((o) => o.studentId === r.studentId)
  );

  const pickStudent = (sid: string) => {
    setOffId(sid);
    const stu = roster.find((r) => r.studentId === sid);
    setOffName(stu?.name ?? "");
    setOffRoll(stu?.roll ?? "");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Attendance", href: "/faculty/attendance" },
          { label: "Live" },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold text-text-primary">Live attendance</h1>
        {session && (
          <Badge variant={session.status === "open" ? "success" : "offline"}>
            {session.status === "open" ? "LIVE" : "CLOSED"}
          </Badge>
        )}
        {session && (
          <span className="ml-auto flex items-center gap-2 text-xs text-text-secondary">
            {refreshedAt && <>Updated {refreshedAt.toLocaleTimeString()}</>}
            <Button size="sm" variant="ghost" onClick={() => void refresh(session.id)}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </span>
        )}
      </div>

      {!session && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Open a session</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {focusOptions.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs text-text-secondary">Class (your classes)</label>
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
                    className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm"
                  >
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>
                        {o.className}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-text-secondary">Subject</label>
                  {selected && selected.subjects.length > 0 ? (
                    <select
                      value={subjectCode}
                      onChange={(e) => setSubjectCode(e.target.value)}
                      className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm"
                    >
                      {selected.subjects.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  ) : (
                    <Input value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} placeholder="DS" />
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs text-text-secondary">Class</label>
                  <Input value={classLabel} onChange={(e) => setClassLabel(e.target.value)} placeholder="e.g. CSE-3A" />
                </div>
                <div>
                  <label className="text-xs text-text-secondary">Subject code</label>
                  <Input value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} placeholder="DS" />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-text-secondary">Hall / room</label>
                <Input value={hall} onChange={(e) => setHall(e.target.value)} placeholder="LH-201" />
              </div>
              <div>
                <label className="text-xs text-text-secondary">Period #</label>
                <Input type="number" min={1} value={periodNo} onChange={(e) => setPeriodNo(Number(e.target.value))} />
              </div>
            </div>

            <p className="text-xs text-text-muted">
              Opening a session immediately shows a check-in prompt on your students&rsquo;
              dashboards. No proof photo is required — add one only if you want to.
            </p>

            {err && <p className="text-sm text-rose-600">{err}</p>}
            <Button onClick={start} disabled={busy === "start"}>
              {busy === "start" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              <span className="ml-1">Start session</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {session && (
        <>
          {/* Session identity + reconciliation */}
          <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle className="text-base">
                  {session.classLabel} · Period {session.periodNo}
                  {session.subjectCode ? ` · ${session.subjectCode}` : ""}
                </CardTitle>
                <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-text-secondary">
                  {session.hall && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {session.hall}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" /> {roster.length} students on roster
                  </span>
                  <span>session {session.id}</span>
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-bg-base p-3 text-center">
                  <div className="text-xs text-text-secondary">In room (counted)</div>
                  <input
                    type="number"
                    min={0}
                    value={session.physicalCount}
                    onChange={(e) => updateCount(Number(e.target.value))}
                    disabled={session.status !== "open"}
                    className="mt-1 w-full bg-transparent text-center text-2xl font-semibold text-text-primary outline-none"
                  />
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center dark:border-emerald-900 dark:bg-emerald-900/20">
                  <div className="text-xs text-emerald-700 dark:text-emerald-300">Online confirmed</div>
                  <div className="mt-1 text-2xl font-semibold text-emerald-700 dark:text-emerald-300">{onlineTotal}</div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-center dark:border-amber-900 dark:bg-amber-900/20">
                  <div className="text-xs text-amber-700 dark:text-amber-300">Added offline</div>
                  <div className="mt-1 text-2xl font-semibold text-amber-700 dark:text-amber-300">{offlineTotal}</div>
                </div>
                <div className="rounded-lg border border-border bg-bg-surface p-3 text-center">
                  <div className="text-xs text-text-secondary">Present (roster)</div>
                  <div className="mt-1 text-2xl font-semibold text-text-primary">{presented}</div>
                  <div className="text-[10px] text-text-muted">{identified} via online + offline</div>
                </div>
              </div>

              {/* Roster progress */}
              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-text-secondary">
                  <span>
                    {presented} present · {absent} absent · {unaccounted} unaccounted
                  </span>
                  <span>{roster.length ? Math.round(((presented + absent) / roster.length) * 100) : 0}% accounted</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-bg-base">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${roster.length ? ((presented + absent) / roster.length) * 100 : 0}%` }}
                  />
                </div>
              </div>

              {session.status === "open" && (
                <div
                  className={
                    "flex items-start gap-2 rounded-lg p-3 text-sm " +
                    (mismatch
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
                      : "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200")
                  }
                >
                  {mismatch ? (
                    <>
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Room count ({session.physicalCount}) and present on roster ({presented}) don&rsquo;t match yet.
                        {remainingToMark > 0
                          ? ` ${remainingToMark} student${remainingToMark === 1 ? "" : "s"} are in the room but not marked — open full details and use “Mark remaining present”.`
                          : " Check the roster for students marked present who are not in the room."}
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>Room count matches present on roster ({presented}). Ready to finalize.</span>
                    </>
                  )}
                </div>
              )}

              {session.status === "closed" && (
                <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
                  Session closed · final count <b>{session.finalCount}</b>
                  {session.closedAt ? ` · ${new Date(session.closedAt).toLocaleString()}` : ""}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Proof photo — optional, removable */}
          {session.status === "open" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Proof photo{" "}
                  <span className="text-xs font-normal text-text-secondary">(optional — skip if not needed)</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-text-secondary">
                  Attach a photo only if you want extra proof. Attendance works fully without one, and you can remove it any time before closing.
                </p>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f || !session) return;
                    setBusy("photo");
                    try {
                      const b64 = await new Promise<string>((res, rej) => {
                        const r = new FileReader();
                        r.onload = () => res(String(r.result));
                        r.onerror = () => rej(r.error);
                        r.readAsDataURL(f);
                      });
                      const r = await api("photo", { sessionId: session.id, photo: b64 });
                      if (r.success) setSession((s) => (s ? { ...s, photo: b64 } : s));
                    } finally { setBusy(null); }
                  }}
                  className="text-sm"
                />
                {session.photo && (
                  <div className="flex flex-col gap-2">
                    <img src={session.photo} alt="proof" className="mt-1 max-h-40 rounded border" />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        setBusy("photo");
                        try {
                          const r = await api("photo", { sessionId: session.id, photo: "" });
                          if (r.success) setSession((s) => (s ? { ...s, photo: undefined } : s));
                        } finally { setBusy(null); }
                      }}
                      disabled={busy === "photo"}
                    >
                      Remove photo
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {session.photo && session.status === "closed" && (
            <Card>
              <CardHeader><CardTitle className="text-base">Proof photo</CardTitle></CardHeader>
              <CardContent>
                <img src={session.photo} alt="proof" className="max-h-60 rounded border" />
              </CardContent>
            </Card>
          )}

          <div className="flex justify-end">
            <Link
              href={`/faculty/attendance/live/${session.id}`}
              className="inline-flex items-center gap-1 text-sm font-medium text-sky-600 hover:underline"
            >
              View full details (who&rsquo;s in / out) <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Online pool */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Online confirmed ({onlineTotal})</CardTitle>
            </CardHeader>
            <CardContent>
              {onlineTotal === 0 ? (
                <p className="text-sm text-text-secondary">No students confirmed yet — they&rsquo;ll appear here automatically.</p>
              ) : (
                <ul className="space-y-1">
                  {session.onlinePool.map((c) => (
                    <li key={c.studentId} className="flex items-center justify-between border-b border-border py-1.5 text-sm last:border-0">
                      <span>
                        {c.name} <span className="text-xs text-text-secondary">({c.roll})</span>
                      </span>
                      <span className="text-xs text-text-secondary">{new Date(c.confirmedAt).toLocaleTimeString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Offline additions with undo */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Added offline ({offlineTotal})</CardTitle>
            </CardHeader>
            <CardContent>
              {offlineTotal === 0 ? (
                <p className="text-sm text-text-secondary">None added.</p>
              ) : (
                <ul className="space-y-1">
                  {session.offlineAdded.map((o) => (
                    <li key={o.studentId} className="flex items-center justify-between gap-2 border-b border-border py-1.5 text-sm last:border-0">
                      <span className="min-w-0">
                        {o.name} <span className="text-xs text-text-secondary">({o.roll})</span>
                        <span className="block text-xs text-text-muted">{o.reason} · by {o.addedBy}</span>
                      </span>
                      {session.status === "open" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeOffline(o.studentId)}
                          disabled={busy === `rm-${o.studentId}`}
                          aria-label={`Undo offline addition for ${o.name}`}
                        >
                          {busy === `rm-${o.studentId}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Undo
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Add offline student */}
          {session.status === "open" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add a student who couldn&rsquo;t join online</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {addable.length > 0 ? (
                  <div>
                    <label className="text-xs text-text-secondary">Pick from roster</label>
                    <select
                      value={offId}
                      onChange={(e) => pickStudent(e.target.value)}
                      className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm"
                    >
                      <option value="">Select a student…</option>
                      {addable.map((r) => (
                        <option key={r.studentId} value={r.studentId}>
                          {r.name} · {r.roll}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="Student ID" value={offId} onChange={(e) => setOffId(e.target.value)} />
                    <Input placeholder="Name" value={offName} onChange={(e) => setOffName(e.target.value)} />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-text-secondary">Roll no.</label>
                    <Input value={offRoll} onChange={(e) => setOffRoll(e.target.value)} placeholder="Roll number" />
                  </div>
                  <div>
                    <label className="text-xs text-text-secondary">Reason</label>
                    <Input value={offReason} onChange={(e) => setOffReason(e.target.value)} placeholder="Unable to join online" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={offBy}
                    onChange={(e) => setOffBy(e.target.value)}
                    className="rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm"
                  >
                    <option value="faculty">Added by faculty</option>
                    <option value="cr">Added by Class Representative</option>
                  </select>
                  <Button onClick={addOffline} disabled={busy === "add" || !offId.trim()}>
                    {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    <span className="ml-1">Add offline</span>
                  </Button>
                </div>
                {err && <p className="text-sm text-rose-600">{err}</p>}
              </CardContent>
            </Card>
          )}

          <div className="flex gap-2">
            {session.status === "open" && (
              <Button variant="danger" onClick={close} disabled={busy === "close"}>
                {busy === "close" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                <span className="ml-1">Close &amp; finalize</span>
              </Button>
            )}
            <Button variant="ghost" onClick={() => setSession(null)}>New session</Button>
          </div>
        </>
      )}      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}
