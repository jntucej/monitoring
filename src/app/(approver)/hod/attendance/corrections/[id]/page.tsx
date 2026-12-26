"use client";

/**
 * /hod/attendance/corrections/[id] — deep per-record review page.
 *
 * High-context view of a single attendance correction / dispute:
 *   1. The dispute itself (status, reason, evidence, resolution, actor/timestamps).
 *   2. The student's identity + department/year/section + class/section context.
 *   3. Attendance on the disputed date.
 *   4. Surrounding ±3 day window (trend context).
 *   5. Related open disputes by the same student (dedupe by date).
 *
 * Backs on GET /api/hod/attendance/corrections/[id]. Resolution action
 * reuses the existing POST /api/hod/attendance/corrections/[id]/resolve.
 *
 * Dedicated detail page (no side drawer) per the Institutional OS UI rule.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

// ── Types ────────────────────────────────────────────────────────────────────

interface Correction {
  id: string;
  date: string;
  reason: string;
  evidence: string | null;
  status: string;
  resolution: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Student {
  id: string;
  name: string | null;
  email: string | null;
  uniqueId: string | null;
  departmentId: string | null;
  role: string | null;
  roll: string | null;
  section: string | null;
  year: number | null;
  department: string | null;
}

interface AttendanceRecordRow {
  id: string;
  date: string;
  status: string | null;
  class_id: string | null;
  time_in: string | null;
  time_out: string | null;
  dedupe_key: string | null;
}

interface RelatedDispute {
  id: string;
  date: string;
  reason: string;
  status: string;
  created_at: string;
}

interface CorrectionDetail {
  correction: Correction;
  student: Student;
  attendanceOnDate: AttendanceRecordRow[];
  attendanceContext: AttendanceRecordRow[];
  relatedDisputes: RelatedDispute[];
  classContext: {
    class_id: string;
    name: string | null;
    year: number | null;
    section: string | null;
    department_id: string | null;
  } | null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_TONE: Record<string, string> = {
  OPEN: "border-action-warning/30 bg-action-warning/10 text-action-warning",
  IN_REVIEW: "border-action-info/30 bg-action-info/10 text-action-info",
  RESOLVED: "border-action-success/30 bg-action-success/10 text-action-success",
  DISMISSED: "border-action-danger/30 bg-action-danger/10 text-action-danger",
};

const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  IN_REVIEW: "In review",
  RESOLVED: "Resolved",
  DISMISSED: "Dismissed",
};

const STATUS_DOT: Record<string, string> = {
  OPEN: "bg-action-warning",
  IN_REVIEW: "bg-action-info",
  RESOLVED: "bg-action-success",
  DISMISSED: "bg-action-danger",
};

const ATTENDANCE_TONE: Record<string, string> = {
  present: "text-action-success",
  PRESENT: "text-action-success",
  late: "text-action-warning",
  LATE: "text-action-warning",
  absent: "text-action-danger",
  ABSENT: "text-action-danger",
  UNMARKED: "text-text-muted",
  null: "text-text-muted",
};

function attendanceTone(status: string | null | undefined): string {
  if (status == null) return ATTENDANCE_TONE.null ?? "text-text-muted";
  return ATTENDANCE_TONE[status] ?? "text-text-secondary";
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

// ── Component ────────────────────────────────────────────────────────────────

export default function CorrectionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [data, setData] = useState<CorrectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolution, setResolution] = useState("");
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/hod/attendance/corrections/${encodeURIComponent(id)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) {
        throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      }
      setData(body.data as CorrectionDetail);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load correction");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = useCallback(
    async (approve: boolean) => {
      if (!id) return;
      setResolving(true);
      setBanner(null);
      try {
        const res = await fetch(
          `/api/hod/attendance/corrections/${encodeURIComponent(id)}/resolve`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", ...getAuthHeaders() },
            body: JSON.stringify({ approve, resolution }),
          },
        );
        const body = await res.json().catch(() => null);
        if (!res.ok || body?.data == null) {
          throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
        }
        setBanner({
          kind: "ok",
          text: approve
            ? "Correction approved. Attendance updated."
            : "Correction dismissed. Attendance record left unchanged.",
        });
        setResolution("");
        await load();
      } catch (e) {
        setBanner({
          kind: "err",
          text: e instanceof Error ? e.message : "Failed to resolve correction",
        });
      } finally {
        setResolving(false);
      }
    },
    [id, resolution, load],
  );

  if (!id) {
    return <div className="p-6 text-sm text-text-muted">Missing correction id.</div>;
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-text-muted" role="status">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Loading correction…
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-3 p-6">
        <div className="flex items-center gap-2 text-sm text-action-danger" role="alert">
          <XCircle className="size-4" aria-hidden="true" />
          {error}
        </div>
        <Link href="/hod/attendance/corrections" className="text-sm font-semibold text-action-info hover:underline">
          Back to corrections
        </Link>
      </div>
    );
  }

  const d = data!;

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 px-4 py-5 sm:px-6 sm:py-6">
      {/* Breadcrumb + header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/hod/attendance/corrections"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-text-muted hover:text-text-primary"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Corrections
          </Link>
          <span className="text-text-muted" aria-hidden="true">/</span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-text-primary">
              Correction detail
            </h1>
            <p className="text-xs text-text-muted font-mono">{d.correction.id}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 text-xs font-semibold text-text-primary hover:bg-bg-elevated disabled:opacity-50"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {banner && (
        <div
          role={banner.kind === "ok" ? "status" : "alert"}
          className={
            banner.kind === "ok"
              ? "rounded-xl border border-action-success/30 bg-action-success/5 p-3 text-sm text-action-success"
              : "rounded-xl border border-action-danger/30 bg-action-danger/5 p-3 text-sm text-action-danger"
          }
        >
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Left column: dispute + resolution form */}
        <div className="space-y-4 lg:col-span-2">
          {/* Correction card */}
          <section className="surface-card min-w-0 space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-text-primary">
                  Dispute record
                </h2>
                <p className="mt-0.5 text-xs text-text-muted">
                  Raised {fmtDateTime(d.correction.createdAt)} · updated {fmtDateTime(d.correction.updatedAt)}
                </p>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${STATUS_TONE[d.correction.status] ?? "border-border bg-bg-elevated text-text-muted"}`}>
                <span className={`size-1.5 rounded-full ${STATUS_DOT[d.correction.status] ?? "bg-text-muted"}`} aria-hidden="true" />
                {STATUS_LABEL[d.correction.status] ?? d.correction.status}
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Date</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 text-text-primary">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {d.correction.date}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Status</dt>
                <dd className="mt-0.5 text-text-primary">{STATUS_LABEL[d.correction.status] ?? d.correction.status}</dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Reason</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-text-primary">{d.correction.reason}</dd>
              </div>
              {d.correction.evidence && (
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Evidence</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-text-secondary">{d.correction.evidence}</dd>
                </div>
              )}
            </dl>

            {d.correction.resolution && (
              <div className="rounded-lg border border-action-success/25 bg-action-success/5 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-action-success">
                  Resolution
                </p>
                <p className="mt-1 text-sm text-text-primary">{d.correction.resolution}</p>
                <p className="mt-1 text-[11px] text-text-muted">
                  {d.correction.resolvedBy ? `By ${d.correction.resolvedBy}` : "By HOD"}
                  {d.correction.resolvedAt ? ` · ${fmtDateTime(d.correction.resolvedAt)}` : ""}
                </p>
              </div>
            )}
          </section>

          {/* Resolution form */}
          <section className="surface-card min-w-0 space-y-3 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-text-primary">Resolve</h2>
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Resolution note (optional)
              </span>
              <textarea
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                rows={3}
                disabled={resolving}
                className="mt-1 w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring disabled:opacity-50"
                placeholder="Explain the decision (approval or rejection)."
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void resolve(true)}
                disabled={resolving}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-action-success px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                {resolving ? "Resolving…" : "Approve"}
              </button>
              <button
                type="button"
                onClick={() => void resolve(false)}
                disabled={resolving}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-action-danger/30 bg-action-danger/5 px-3 text-sm font-semibold text-action-danger hover:bg-action-danger/10 disabled:opacity-50"
              >
                <XCircle className="size-4" aria-hidden="true" />
                {resolving ? "Resolving…" : "Dismiss"}
              </button>
            </div>
            <p className="text-[11px] text-text-muted">
              Approve marks the correction RESOLVED and updates the attendance record.
              Dismiss marks it DISMISSED and leaves the attendance record unchanged.
            </p>
          </section>
        </div>

        {/* Right column: student + context */}
        <div className="space-y-4">
          {/* Student identity */}
          <section className="surface-card min-w-0 space-y-2 p-4">
            <h2 className="text-sm font-semibold text-text-primary">Student</h2>
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-full bg-bg-elevated text-text-primary">
                <Users className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text-primary">
                  {d.student.name ?? "Unknown student"}
                </p>
                <p className="font-mono text-xs text-text-muted">
                  {d.student.roll ?? d.student.uniqueId ?? d.student.id}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-text-muted">Department</dt>
                <dd className="text-right text-text-primary">{d.student.department ?? d.student.departmentId ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-muted">Year / Section</dt>
                <dd className="text-right text-text-primary">
                  {d.student.year ? `Y${d.student.year}` : "—"}
                  {d.student.section ? ` · ${d.student.section}` : ""}
                </dd>
              </div>
              {d.student.email && (
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">Email</dt>
                  <dd className="max-w-[55%] truncate text-right text-text-primary">{d.student.email}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* Class context */}
          <section className="surface-card min-w-0 space-y-2 p-4">
            <h2 className="text-sm font-semibold text-text-primary">Class context</h2>
            {d.classContext ? (
              <>
                <p className="text-sm font-semibold text-text-primary">{d.classContext.name ?? d.classContext.class_id}</p>
                <p className="text-xs text-text-muted">
                  {d.classContext.year ? `Y${d.classContext.year}` : "—"}
                  {d.classContext.section ? ` · ${d.classContext.section}` : ""}
                </p>
              </>
            ) : (
              <p className="text-xs text-text-muted">No class/section match found.</p>
            )}
          </section>

          {/* Related disputes */}
          <section className="surface-card min-w-0 space-y-2 p-4">
            <h2 className="text-sm font-semibold text-text-primary">
              Related open disputes ({d.relatedDisputes.length})
            </h2>
            {d.relatedDisputes.length === 0 ? (
              <p className="text-xs text-text-muted">No other open disputes by this student.</p>
            ) : (
              <ul className="divide-y divide-border">
                {d.relatedDisputes.map((r) => (
                  <li key={r.id} className="py-2">
                    <Link href={`/hod/attendance/corrections/${r.id}`} className="block text-xs hover:text-text-primary">
                      <p className="font-semibold text-text-primary">{r.date}</p>
                      <p className="text-text-muted">{r.reason}</p>
                      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-text-muted">{r.status}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Attendance on the disputed date + context window */}
      <section className="surface-card min-w-0 space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text-primary">
            Attendance on {d.correction.date}
          </h2>
          <span className="inline-flex items-center gap-1 text-xs text-text-muted">
            <FileText className="size-3.5" aria-hidden="true" />
            {d.attendanceOnDate.length} record(s)
          </span>
        </div>

        {d.attendanceOnDate.length === 0 ? (
          <p className="text-xs text-text-muted">
            No attendance record on the disputed date.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-bg-elevated/60">
                  <th className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-text-muted">Date</th>
                  <th className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-text-muted">Status</th>
                  <th className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-text-muted">Class</th>
                  <th className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-text-muted">Time in</th>
                  <th className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-text-muted">Time out</th>
                </tr>
              </thead>
              <tbody>
                {d.attendanceOnDate.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-b-0">
                    <td className="px-3 py-3 text-text-primary">{r.date}</td>
                    <td className={`px-3 py-3 font-semibold ${attendanceTone(r.status)}`}>{r.status ?? "UNMARKED"}</td>
                    <td className="px-3 py-3 font-mono text-xs text-text-muted">{r.class_id ?? "—"}</td>
                    <td className="px-3 py-3 text-text-muted">{r.time_in ?? "—"}</td>
                    <td className="px-3 py-3 text-text-muted">{r.time_out ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-border pt-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Surrounding window (±3 days)
          </h3>
          {d.attendanceContext.length === 0 ? (
            <p className="mt-1 text-xs text-text-muted">No attendance records in the window.</p>
          ) : (
            <ul className="mt-1 grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-3 lg:grid-cols-4">
              {d.attendanceContext.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-elevated/40 px-2 py-1.5">
                  <span className="text-text-muted">{r.date}</span>
                  <span className={`font-semibold ${attendanceTone(r.status)}`}>{r.status ?? "UNMARKED"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Audit / provenance footer */}
      <p className="text-[11px] text-text-muted">
        IDs: correction <span className="font-mono">{d.correction.id}</span> · student{" "}
        <span className="font-mono">{d.student.id}</span>. Data read via
        GET /api/hod/attendance/corrections/[id]; resolution via
        POST /api/hod/attendance/corrections/[id]/resolve (audit-logged server-side).
      </p>

      <ShieldCheck className="size-4 text-text-muted" aria-hidden="true" />
    </div>
  );
}