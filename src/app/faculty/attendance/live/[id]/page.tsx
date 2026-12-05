"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getAuthHeaders } from "@/lib/utils";
import {
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";

type Status = "present_online" | "present_offline" | "present_counted" | "absent" | "unconfirmed";
interface RosterEntry { studentId: string; name: string; roll: string; status: Status; note?: string; }
interface Confirm { studentId: string; name: string; roll: string; confirmedAt: string; }
interface Offline { studentId: string; name: string; roll: string; reason: string; addedBy: string; addedAt: string; }
interface Session {
  id: string; classLabel: string; subjectCode: string; hall: string; periodNo: number;
  status: "open" | "closed"; physicalCount: number; onlinePool: Confirm[];
  offlineAdded: Offline[]; roster: RosterEntry[]; photo?: string; openedAt: string;
  closedAt?: string; finalCount?: number; notes?: string;
}

async function api(action: string, sessionId: string, body: Record<string, unknown>) {
  const res = await fetch("/api/faculty/attendance/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ action, sessionId, ...body }),
  });
  return res.json();
}

async function loadSession(sid: string): Promise<Session | null> {
  const res = await fetch(`/api/faculty/attendance/session?id=${encodeURIComponent(sid)}`, {
    headers: getAuthHeaders(),
  });
  const j = await res.json().catch(() => null);
  return j?.success ? (j.data as Session) : null;
}

const STATUS_LABEL: Record<Status, { label: string; variant: "success" | "error" | "offline" } | null> = {
  present_online: { label: "Present (online)", variant: "success" },
  present_offline: { label: "Present (added)", variant: "success" },
  present_counted: { label: "Present (counted)", variant: "success" },
  absent: { label: "Absent", variant: "error" },
  unconfirmed: null,
};

type Filter = "all" | "present" | "absent" | "unconfirmed";

export default function SessionDetailPage({ params }: { params: { id: string } }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [notes, setNotes] = useState("");
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    const s = await loadSession(params.id);
    if (s) {
      setSession(s);
      setNotes((n) => n || s.notes || "");
      setRefreshedAt(new Date());
    }
  }, [params.id]);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (!session || session.status !== "open") return;
    timer.current = setInterval(() => void refresh(), 8_000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [session?.status, refresh]);

  const mark = async (sid: string, status: Status, note?: string) => {
    setBusy(sid); setErr(null);
    try {
      const r = await api("mark", params.id, { studentId: sid, status, note });
      if (!r.success) throw new Error(r.error ?? "Failed to mark");
      setSession((s) => {
        if (!s) return s;
        const entry = s.roster.find((e) => e.studentId === sid);
        if (entry) { entry.status = status; if (note) entry.note = note; }
        return s;
      });
    } catch (e) { setErr(String(e)); }
    finally { setBusy(null); }
  };

  const markRemaining = async (status: "present_counted" | "absent") => {
    setBusy(`remaining-${status}`); setErr(null);
    try {
      const r = await api("mark-remaining", params.id, { status });
      if (!r.success) throw new Error(r.error ?? "Failed to update roster");
      await refresh();
    } catch (e) { setErr(String(e)); }
    finally { setBusy(null); }
  };

  const removeOffline = async (studentId: string) => {
    setBusy(`rm-${studentId}`);
    try {
      const r = await api("remove-offline", params.id, { studentId });
      if (r.success) await refresh();
    } finally { setBusy(null); }
  };

  const close = async () => {
    if (!session) return;
    setBusy("close"); setErr(null); setNotice(null);
    try {
      const r = await api("close", params.id, { notes });
      if (!r.success) throw new Error(r.error ?? "Failed to close");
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
    } catch (e) { setErr(String(e)); }
    finally { setBusy(null); }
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
      return r.name.toLowerCase().includes(q) || r.roll.toLowerCase().includes(q);
    });
  }, [roster, query, filter]);

  if (loading) return (
    <div className="mx-auto max-w-3xl py-12 text-center text-text-secondary">Loading session…</div>
  );
  if (!session) return (
    <div className="mx-auto max-w-3xl py-12 text-center">
      <div className="rounded-lg border p-8 text-center">
        <h3 className="text-text-primary">Session not found</h3>
        <Link href="/faculty/attendance/live" className="mt-2 inline-block text-sm text-sky-600 hover:underline">
          Back to live sessions
        </Link>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Attendance", href: "/faculty/attendance" },
          { label: "Live", href: "/faculty/attendance/live" },
          { label: `${session.classLabel} · P${session.periodNo}` },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">
            {session.classLabel} · Period {session.periodNo}
            {session.subjectCode ? ` · ${session.subjectCode}` : ""}
          </h1>
          <p className="mt-0.5 text-xs text-text-secondary">
            {session.hall || "Room TBA"} · session {session.id}
            {refreshedAt ? ` · updated ${refreshedAt.toLocaleTimeString()}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={session.status === "open" ? "success" : "offline"}>
            {session.status === "open" ? "LIVE" : "CLOSED"}
          </Badge>
          <Button size="sm" variant="ghost" onClick={() => void refresh()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-secondary">
          {notice}
        </div>
      )}

      {/* Session identity */}
      <Card>
        <CardHeader><CardTitle className="text-base">Session details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div><div className="text-xs text-text-secondary">Class</div>
            <div className="font-medium text-text-primary">{session.classLabel}</div></div>
          <div><div className="text-xs text-text-secondary">Subject</div>
            <div className="font-medium text-text-primary">{session.subjectCode || "—"}</div></div>
          <div><div className="text-xs text-text-secondary">Hall / room</div>
            <div className="font-medium text-text-primary">{session.hall || "—"}</div></div>
          <div><div className="text-xs text-text-secondary">Opened</div>
            <div className="font-medium text-text-primary">{new Date(session.openedAt).toLocaleString()}</div></div>
          {session.closedAt && (
            <div><div className="text-xs text-text-secondary">Closed</div>
              <div className="font-medium text-text-primary">{new Date(session.closedAt).toLocaleString()}</div></div>
          )}
          {session.finalCount != null && (
            <div><div className="text-xs text-text-secondary">Final count</div>
              <div className="font-medium text-text-primary">{session.finalCount}</div></div>
          )}
        </CardContent>
      </Card>

      {/* Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-4 text-center dark:border-emerald-900 dark:bg-emerald-900/20">
          <div className="text-xs uppercase tracking-wide text-emerald-600 dark:text-emerald-300">Present</div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{presentCount}</div>
        </div>
        <div className="rounded-lg border border-rose-100 bg-rose-50 p-4 text-center dark:border-rose-900 dark:bg-rose-900/20">
          <div className="text-xs uppercase tracking-wide text-rose-600 dark:text-rose-300">Absent</div>
          <div className="text-2xl font-bold text-rose-700 dark:text-rose-300">{absentCount}</div>
        </div>
        <div className="rounded-lg border p-4 text-center">
          <div className="text-xs uppercase tracking-wide text-text-secondary">Unconfirmed</div>
          <div className="text-2xl font-bold text-text-primary">{unconfirmedCount}</div>
        </div>
        <div className="rounded-lg border p-4 text-center">
          <div className="text-xs uppercase tracking-wide text-text-secondary">Total expected</div>
          <div className="text-2xl font-bold text-text-primary">{roster.length}</div>
        </div>
      </div>

      {/* Proof photo — only render when present, no empty card */}
      {session.photo && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base">
            <Camera className="h-4 w-4" /> Proof photo
          </CardTitle></CardHeader>
          <CardContent>
            <img src={session.photo} alt="proof" className="max-h-64 max-w-full rounded border" />
          </CardContent>
        </Card>
      )}

      {/* Roster: who's in / out */}
      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" /> Roster ({roster.length})
            </CardTitle>
            {session.status === "open" && unconfirmedCount > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => markRemaining("present_counted")}
                  disabled={busy === "remaining-present_counted"}
                >
                  {busy === "remaining-present_counted" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Mark remaining present
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => markRemaining("absent")}
                  disabled={busy === "remaining-absent"}
                >
                  {busy === "remaining-absent" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                  Mark remaining absent
                </Button>
              </div>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or roll…"
                className="pl-7"
              />
            </div>
            {(
              [
                ["all", `All ${roster.length}`],
                ["present", `Present ${presentCount}`],
                ["absent", `Absent ${absentCount}`],
                ["unconfirmed", `Unconfirmed ${unconfirmedCount}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={
                  "rounded-full px-3 py-1.5 text-xs font-medium transition-colors " +
                  (filter === key
                    ? "bg-action-primary text-white"
                    : "bg-surface-2 text-text-secondary hover:bg-surface-3")
                }
                aria-pressed={filter === key}
              >
                {label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto">
          {err && <p className="mb-2 text-sm text-rose-600">{err}</p>}
          {filtered.length === 0 ? (
            <p className="py-4 text-center text-sm text-text-secondary">
              No students match this search/filter.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-slate-800">
                  <th className="pb-2 text-left text-text-secondary">Student</th>
                  <th className="pb-2 text-left text-text-secondary">Roll</th>
                  <th className="pb-2 text-left text-text-secondary">Status</th>
                  <th className="w-48 pb-2 text-right text-text-secondary">Mark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-slate-800">
                {filtered.map((r) => {
                  const st = STATUS_LABEL[r.status];
                  return (
                    <tr key={r.studentId} className="hover:bg-slate-50 dark:hover:bg-slate-900/30">
                      <td className="p-3">{r.name}</td>
                      <td className="p-3 text-text-secondary">{r.roll}</td>
                      <td className="p-3">
                        {st ? (
                          <Badge variant={st.variant}>{st.label}</Badge>
                        ) : (
                          <Badge variant="offline">Unconfirmed</Badge>
                        )}
                        {r.note && <span className="ml-2 text-[10px] text-text-secondary">{r.note}</span>}
                      </td>
                      <td className="flex justify-end gap-1 p-3 text-right">
                        {session.status === "open" && (
                          <>
                            <Button size="sm" onClick={() => mark(r.studentId, "present_counted")} disabled={busy === r.studentId}>
                              Present
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => mark(r.studentId, "absent")} disabled={busy === r.studentId}>
                              Absent
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Online pool */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base">
          <CheckCircle2 className="h-4 w-4" /> Online pool ({session.onlinePool.length}) — confirmed themselves
        </CardTitle></CardHeader>
        <CardContent>
          {session.onlinePool.length === 0 ? (
            <p className="text-sm text-text-secondary">None confirmed online.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {session.onlinePool.map((c) => (
                <li key={c.studentId} className="flex items-center justify-between py-1">
                  <span>{c.name} <span className="text-[10px] text-text-secondary">({c.roll})</span></span>
                  <span className="text-[10px] text-text-secondary">{new Date(c.confirmedAt).toLocaleTimeString()}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Offline added */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base">
          <Upload className="h-4 w-4" /> Added offline ({session.offlineAdded.length}) — couldn&rsquo;t join online
        </CardTitle></CardHeader>
        <CardContent>
          {session.offlineAdded.length === 0 ? (
            <p className="text-sm text-text-secondary">None added offline.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {session.offlineAdded.map((o) => (
                <li key={o.studentId} className="flex items-center justify-between gap-2 border-b border-border py-1.5 last:border-0">
                  <span className="min-w-0">
                    {o.name} <span className="text-[10px] text-text-secondary">({o.roll})</span>
                    <span className="block text-[10px] text-text-muted">{o.reason} · by {o.addedBy}</span>
                  </span>
                  {session.status === "open" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeOffline(o.studentId)}
                      disabled={busy === `rm-${o.studentId}`}
                    >
                      {busy === `rm-${o.studentId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                      Undo
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Notes — saved when the session is finalized */}
      {session.status === "open" && (
        <Card>
          <CardHeader><CardTitle className="text-base">Session notes (saved on finalize)</CardTitle></CardHeader>
          <CardContent>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note for this session…"
              className="w-full"
            />
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {session.status === "open" && (
          <Button onClick={close} disabled={busy === "close"}>
            {busy === "close" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            <span className="ml-1">Close &amp; finalize</span>
          </Button>
        )}
        <Link href="/faculty/attendance/live"><Button variant="ghost">New session</Button></Link>
        <Link href="/faculty/attendance"><Button variant="ghost">Attendance hub</Button></Link>
      </div>      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}
