"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Save, Loader2 } from "lucide-react";

interface CoordRow { scopeId?: string; representativeType?: string; }
interface RosterRow {
  personId: string; name: string; roll: string | null;
  status: "present" | "absent" | "late" | "excused";
  note: string | null; confirmed: boolean; marked: boolean;
}
interface MeResponse { data?: { coordinators?: CoordRow[] }; coordinators?: CoordRow[]; }

export default function CrAttendancePage() {
  const [classes, setClasses] = useState<{ id: string; label: string }[]>([]);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [periodNo, setPeriodNo] = useState(1);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/class-coordinators/me", { credentials: "include" });
        if (!res.ok) return;
        const json = (await res.json()) as MeResponse;
        const list = json?.data?.coordinators ?? json?.coordinators ?? [];
        const opts = (Array.isArray(list) ? list : [])
          .filter((c) => c.scopeId)
          .map((c) => ({ id: c.scopeId as string, label: `${c.scopeId} (${c.representativeType ?? "CR"})` }));
        if (alive) {
          setClasses(opts);
          if (opts.length && !classId) setClassId(opts[0].id);
        }
      } catch { /* ignore */ }
    })();
    return () => { alive = false; };
  }, []);

  async function loadRoster() {
    if (!classId) return;
    setLoading(true); setErr(null); setMsg(null);
    try {
      const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/attendance/period?date=${date}&periodNo=${periodNo}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load roster");
      setRoster((json?.data?.roster ?? []) as RosterRow[]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
    } finally { setLoading(false); }
  }

  useEffect(() => { if (classId) loadRoster(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [classId, date, periodNo]);

  function setStatus(i: number, status: RosterRow["status"]) {
    setRoster((prev) => prev.map((r, idx) => (idx === i ? { ...r, status } : r)));
  }
  function setNote(i: number, note: string) {
    setRoster((prev) => prev.map((r, idx) => (idx === i ? { ...r, note } : r)));
  }

  async function submit() {
    if (!classId) return;
    setSaving(true); setErr(null); setMsg(null);
    try {
      const res = await fetch(`/api/classes/${encodeURIComponent(classId)}/attendance/period`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date, periodNo,
          entries: roster.map((r) => ({ personId: r.personId, status: r.status, note: r.note })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Save failed");
      const d = json?.data;
      setMsg(`Saved ${d?.recorded ?? 0} entries${d?.pending ? ` (${d.pending} pending faculty confirmation)` : ""}${d?.autoConfirmed ? " — posted directly" : ""}.`);
      await loadRoster();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  }

  return (
    <div className="mx-auto min-w-0 max-w-[900px] space-y-4 px-4 py-5 md:px-6">
      <div className="flex items-center gap-2">
        <Link href="/student/coordinator" className="text-text-secondary hover:text-text-primary">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-lg font-semibold text-text-primary">Take class attendance</h1>
      </div>

      {classes.length === 0 && (
        <p className="text-sm text-text-secondary">You are not an active class representative.</p>
      )}

      <div className="flex flex-wrap gap-3 rounded-xl border border-border-subtle bg-bg-surface p-3">
        <label className="flex flex-col text-xs text-text-secondary">
          Class
          <select value={classId} onChange={(e) => setClassId(e.target.value)} className="mt-1 rounded border border-border-subtle bg-bg-base px-2 py-1 text-sm text-text-primary">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs text-text-secondary">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 rounded border border-border-subtle bg-bg-base px-2 py-1 text-sm text-text-primary" />
        </label>
        <label className="flex flex-col text-xs text-text-secondary">
          Period
          <input type="number" min={1} value={periodNo} onChange={(e) => setPeriodNo(Number(e.target.value) || 1)} className="mt-1 w-16 rounded border border-border-subtle bg-bg-base px-2 py-1 text-sm text-text-primary" />
        </label>
        <button onClick={loadRoster} className="self-end rounded bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary hover:opacity-90">Load</button>
      </div>

      {err && <p className="text-sm text-red-500">{err}</p>}
      {msg && <p className="text-sm text-green-600">{msg}</p>}

      {loading ? (
        <div className="flex items-center gap-2 text-text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Loading roster…</div>
      ) : (
        roster.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-border-subtle">
            <table className="w-full text-sm">
              <thead className="bg-bg-elevated text-text-secondary">
                <tr>
                  <th className="px-3 py-2 text-left">Student</th>
                  <th className="px-3 py-2 text-left">Roll</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">Note</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((r, i) => (
                  <tr key={r.personId} className="border-t border-border-subtle">
                    <td className="px-3 py-2 text-text-primary">{r.name}</td>
                    <td className="px-3 py-2 text-text-secondary">{r.roll ?? "—"}</td>
                    <td className="px-3 py-2">
                      <select value={r.status} onChange={(e) => setStatus(i, e.target.value as RosterRow["status"])} className="rounded border border-border-subtle bg-bg-base px-2 py-1 text-sm text-text-primary">
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="late">Late</option>
                        <option value="excused">Excused</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input value={r.note ?? ""} onChange={(e) => setNote(i, e.target.value)} placeholder="note" className="w-full rounded border border-border-subtle bg-bg-base px-2 py-1 text-sm text-text-primary" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {roster.length > 0 && (
        <div className="flex justify-end">
          <button onClick={submit} disabled={saving} className="flex items-center gap-2 rounded bg-action-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save attendance
          </button>
        </div>
      )}
    </div>
  );
}