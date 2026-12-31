"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock, UserCircle } from "lucide-react";
import Link from "next/link";

interface Entry { personId: string; name: string; roll: string | null; status: string; note: string | null; confirmed: boolean; }
interface Period {
  classId: string; className: string; teacherName: string | null; subject: string | null; hall: string | null; crId: string | null; crName: string | null;
  date: string; periodNo: number; startTime: string | null; endTime: string | null; enrolled: number; present: number; absent: number; pending: number; taken: boolean;
  source: string | null; recordedBy: string | null; confirmedBy: string | null; entries: Entry[];
}

export default function MemberDetailPage() {
  const params = useParams();
  const classId = Array.isArray(params.classId) ? params.classId[0] : (params.classId as string);
  const date = Array.isArray(params.date) ? params.date[0] : (params.date as string);
  const periodNo = Number(Array.isArray(params.periodNo) ? params.periodNo[0] : params.periodNo);
  const personId = Array.isArray(params.personId) ? params.personId[0] : (params.personId as string);

  const [period, setPeriod] = useState<Period | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/attendance/report?dateFrom=${date}&dateTo=${date}&classId=${classId}`, { credentials: "include" })
      .then((r) => r.json())
      .then((j) => {
        const periods = (j?.data?.periods ?? []) as Period[];
        const p = periods.find((x) => x.periodNo === periodNo) ?? null;
        setPeriod(p);
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, [classId, date, periodNo]);

  const entry = period?.entries.find((e) => e.personId === personId) ?? null;

  if (loading) return <div className="p-6 text-text-secondary flex items-center gap-2"><Clock className="h-4 w-4 animate-spin" /> Loading…</div>;
  if (err) return <div className="p-6 text-red-500">{err}</div>;
  if (!period || !entry) return <div className="p-6 text-text-secondary">Member not found.</div>;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <Link href={`/principal/attendance/${classId}/${date}/${periodNo}`} className="flex items-center gap-1 text-xs text-action-primary hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to period {periodNo}
      </Link>

      <div>
        <h1 className="text-lg font-semibold text-text-primary">{entry.name}</h1>
        <p className="text-xs text-text-secondary">Roll: {entry.roll ?? "—"} · {period.className} · Period {period.periodNo} · {period.subject ?? "—"}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card label="Status" value={entry.status} />
        <Card label="Confirmed" value={entry.confirmed ? "Yes" : "Pending"} />
        <Card label="Recorded by" value={period.recordedBy ?? "—"} />
        <Card label="Confirmed by" value={period.confirmedBy ?? (period.pending > 0 ? "pending" : "—")} />
      </div>

      {entry.note && (
        <div className="rounded-xl border border-border-subtle bg-bg-surface p-3">
          <p className="text-xs text-text-secondary mb-1">Note</p>
          <p className="text-sm text-text-primary">{entry.note}</p>
        </div>
      )}

      <div className="text-xs text-text-secondary">
        Class: {period.className} · Date: {period.date} · Time: {period.startTime ?? "—"}–{period.endTime ?? "—"} · Hall: {period.hall ?? "—"} · CR: {period.crName ?? "—"}
      </div>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-bg-surface p-3">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className="text-sm font-bold text-text-primary">{value}</p>
    </div>
  );
}