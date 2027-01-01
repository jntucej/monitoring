"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock, Users, Download } from "lucide-react";
import Link from "next/link";

interface Entry { personId: string; name: string; roll: string | null; status: string; note: string | null; confirmed: boolean; }
interface Period {
  classId: string; className: string; teacherName: string | null; subject: string | null; hall: string | null; crId: string | null; crName: string | null;
  date: string; periodNo: number; startTime: string | null; endTime: string | null; enrolled: number; present: number; absent: number; late: number; excused: number; pending: number; taken: boolean;
  source: string | null; recordedBy: string | null; confirmedBy: string | null; entries: Entry[];
}

export default function PeriodDetailPage() {
  const params = useParams();
  const router = useRouter();
  const classId = Array.isArray(params.classId) ? params.classId[0] : (params.classId as string);
  const date = Array.isArray(params.date) ? params.date[0] : (params.date as string);
  const periodNo = Number(Array.isArray(params.periodNo) ? params.periodNo[0] : params.periodNo);

  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/attendance/report?dateFrom=${date}&dateTo=${date}&classId=${classId}`, { credentials: "include" })
      .then((r) => r.json())
      .then((j) => { setPeriods((j?.data?.periods ?? []) as Period[]); })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, [classId, date]);

  const period = periods.find((p) => p.periodNo === periodNo);
  const sorted = [...periods].sort((a, b) => a.periodNo - b.periodNo);
  const idx = sorted.findIndex((p) => p.periodNo === periodNo);
  const prev = idx > 0 ? sorted[idx - 1] : null;
  const next = idx < sorted.length - 1 ? sorted[idx + 1] : null;

  function nav(p: Period | null) {
    if (!p) return;
    router.push(`/principal/attendance/${classId}/${date}/${p.periodNo}`);
  }

  if (loading) return <div className="p-6 text-text-secondary flex items-center gap-2"><Clock className="h-4 w-4 animate-spin" /> Loading…</div>;
  if (err) return <div className="p-6 text-red-500">{err}</div>;
  if (!period) return <div className="p-6 text-text-secondary">Period not found.</div>;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/principal/attendance" className="flex items-center gap-1 text-xs text-action-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to overview
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">{period.className} — Period {period.periodNo}</h1>
          <p className="text-xs text-text-secondary">{period.subject ?? "—"} · {period.startTime ?? "—"}–{period.endTime ?? "—"} · {period.hall ?? "—"}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => nav(prev)} disabled={!prev} className="rounded bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary hover:opacity-90 disabled:opacity-40">
            <ChevronLeft className="inline h-3.5 w-3.5" /> Prev
          </button>
          <button onClick={() => nav(next)} disabled={!next} className="rounded bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary hover:opacity-90 disabled:opacity-40">
            Next <ChevronRight className="inline h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        <Stat label="Instructor" value={period.teacherName ?? "—"} text />
        <Stat label="Capacity" value={period.enrolled} />
        <Stat label="Present" value={period.present} />
        <Stat label="Absent" value={period.absent} />
        <Stat label="Late" value={period.late} />
        <Stat label="Pending" value={period.pending} />
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-text-secondary">
        <span className="rounded bg-bg-elevated px-2 py-0.5">CR: {period.crName ?? "—"}</span>
        <span className="rounded bg-bg-elevated px-2 py-0.5">Recorded by: {period.recordedBy ?? "—"}</span>
        <span className="rounded bg-bg-elevated px-2 py-0.5">Confirmed by: {period.confirmedBy ?? (period.pending > 0 ? "pending" : "—")}</span>
        <span className="rounded bg-bg-elevated px-2 py-0.5">Source: {period.source ?? "—"}</span>
      </div>

      {/* Roster */}
      <div className="rounded-xl border border-border-subtle overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-bg-elevated text-text-secondary">
            <tr>
              <th className="px-3 py-2 text-left">Member</th>
              <th className="px-3 py-2 text-left">Roll</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Confirmed</th>
              <th className="px-3 py-2 text-left"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {period.entries.map((e) => (
              <tr key={e.personId}>
                <td className="px-3 py-2 text-text-primary">{e.name}</td>
                <td className="px-3 py-2 text-text-secondary">{e.roll ?? "—"}</td>
                <td className="px-3 py-2">
                  <span className={cn("rounded px-2 py-0.5 text-xs", e.status === "present" ? "bg-green-100 text-green-700" : e.status === "absent" ? "bg-red-100 text-red-700" : e.status === "late" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-600")}>{e.status}</span>
                </td>
                <td className="px-3 py-2 text-text-secondary">{e.confirmed ? "yes" : "pending"}</td>
                <td className="px-3 py-2">
                  <Link href={`/principal/attendance/${classId}/${date}/${periodNo}/member/${e.personId}`} className="text-xs text-action-primary hover:underline">Open member</Link>
                </td>
              </tr>
            ))}
            {period.entries.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-text-secondary">No roster rows (period not taken or empty).</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, text }: { label: string; value: string | number; text?: boolean }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-bg-surface p-3">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className={`font-bold ${text ? "text-sm text-text-primary" : "text-2xl"}`}>{value}</p>
    </div>
  );
}

function cn(...classes: (string | false | null | undefined)[]) { return classes.filter(Boolean).join(" "); }