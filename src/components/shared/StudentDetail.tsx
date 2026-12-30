"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import {
  Users, BookOpen, Star, Home, GraduationCap,
  Shield, AlertTriangle, FileText, Phone, Mail,
  Clock, CheckCircle2, XCircle, LogIn, LogOut, ArrowLeftRight,
  Lock, Unlock,
} from "lucide-react";
import { StudentInfographicPanel } from "@/components/shared/StudentInfographicPanel";
import { MovementHistoryPanel } from "@/components/principal/MovementHistoryPanel";

interface StudentDetail {
  id: string;
  name: string;
  roll: string;
  email: string;
  phone?: string;
  uniqueId?: string;
  department: string | null;
  year?: number | null;
  section?: string | null;
  hostelBlock?: string | null;
  roomNumber?: string | null;
  gender?: string | null;
  studentDetails?: {
    studentType?: string;
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
    branch?: string;
    semester?: string;
    course?: string;
    admissionDate?: string;
  } | null;
  status: string;
}

export function StudentDetail({ studentId, backHref = "/" }: { studentId: string; backHref?: string }) {
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        // Professional-role student record keyed by UUID. The generic
        // /api/students/:id route is admin/sysadmin-only and roll-keyed.
        const res = await fetch(`/api/principal/students/${encodeURIComponent(studentId)}`, {
          headers: { ...getAuthHeaders() },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(json?.error?.message ?? "Failed to load student");
          return;
        }
        const payload = json?.data ?? json;
        const match = (payload?.id ? [payload] : []).find((r) => r.id === studentId) ??
          (Array.isArray(payload) ? payload.find((r) => r.id === studentId) ?? payload[0] : payload);
        if (match?.id) setStudent(match as StudentDetail);
        else {
          setStudent(null);
          setError("Student not found.");
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load student");
      } finally {
        setLoading(false);
      }
    })();
  }, [studentId]);

  const { data: attendance, loading: attLoading } = useApiResource<{
    totalClasses?: number;
    presentClasses?: number;
    absentClasses?: number;
    lateClasses?: number;
    attendanceRate?: number | null;
  }>(`/api/students/${encodeURIComponent(studentId)}/attendance`, {
    ttlMs: 60_000,
    enabled: !loading && student !== null,
  });

  const { data: complaints, loading: complaintsLoading } = useApiResource<{
    items?: Array<{ id: string; subject: string; status: string; date: string; category?: string }>;
  }>("/api/complaints?studentId=" + encodeURIComponent(studentId), {
    ttlMs: 60_000,
    enabled: !loading && student !== null,
  });

  const [stopReason, setStopReason] = useState("");
  const [stopBusy, setStopBusy] = useState(false);

  const { data: studentRequests, loading: reqLoading } = useApiResource<{
    requests?: Array<{
      id: string;
      ticket_number: string;
      workflow_type: string;
      status: string;
      reason: string | null;
      created_at: string;
      updated_at: string;
      decision_no: string | null;
      decision_reason: string | null;
      decision_timestamp: string | null;
    }>;
    complaints?: Array<{
      id: string;
      title: string;
      status: string;
      created_at: string;
    }>;
  }>(`/api/principal/students/${encodeURIComponent(studentId)}/requests`, {
    ttlMs: 60_000,
    enabled: !loading,
  });

  const isSuspended = (student?.status ?? "").toUpperCase() === "SUSPENDED";

  const handleToggleStop = async () => {
    setStopBusy(true);
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(studentId)}/movement-stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ stop: !isSuspended, reason: stopReason.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json?.error?.message ?? "Failed to update movement status");
        return;
      }
      setStopReason("");
      // Reload student to refresh status badge
      window.location.reload();
    } catch {
      alert("Failed to update movement status");
    } finally {
      setStopBusy(false);
    }
  };

  const { data: movements, loading: movLoading } = useApiResource<{
    movements?: Array<{
      id: string;
      direction: string;
      reason: string | null;
      location_name: string | null;
      timestamp: string;
      category: string | null;
      curfew_violation: boolean;
    }>;
  }>(`/api/students/${encodeURIComponent(studentId)}/movements`, {
    ttlMs: 60_000,
    enabled: !loading && student !== null,
  });

  if (loading) {
    return <div className="text-sm text-text-muted p-4">Loading student record…</div>;
  }

  // The student record load failed (404/403/network). The overview panel
  // below can still render its own data — show a soft notice, not a hard block.
  if (error && !student) {
    return (
      <div className="space-y-3">
        <a href={backHref} className="text-sm text-indigo-600 hover:underline">← Back</a>
        <div className="text-sm text-text-muted p-4">{error}</div>
        <StudentInfographicPanel studentId={studentId} />
      </div>
    );
  }

  const s = student;

  // The header is shown regardless of whether the by-id record loaded —
  // when s is null the infographic panel below still shows real data.
  const displayName = s?.name ?? "Student";
  const displayRoll = s?.roll ?? "";
  const displayDept = s?.department ?? "";

  return (
    <div className="space-y-4">
      <a href={backHref} className="text-sm text-indigo-600 hover:underline">← Back</a>

      {/* Header */}
      <div className="rounded-xl border border-border bg-surface p-6 flex items-start gap-4">
        <div className="h-14 w-14 rounded-full bg-indigo-100 flex items-center justify-center text-xl font-bold text-indigo-700 shrink-0">
          {displayName?.charAt(0) ?? "?"}
        </div>
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl font-bold text-text-primary truncate">{displayName}</h1>
          <p className="text-sm text-text-muted">
            {displayRoll || "—"} · {displayDept || "—"} · Year {s?.year ?? "—"} · {s?.section ?? "—"}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              <GraduationCap className="h-3 w-3" /> {s?.studentDetails?.studentType ?? "Student"}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              <Home className="h-3 w-3" /> {s?.hostelBlock ? `${s.hostelBlock} · ${s.roomNumber ?? ""}` : "Day Scholar"}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              <Shield className="h-3 w-3" /> <span className="capitalize">{s?.status ?? "—"}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Infographic overview: attendance gauge, P/A/L donut, 14-day trend,
          academic + residential snapshot — the full record as visuals. */}
      <StudentInfographicPanel studentId={studentId} />

      {/* Detail cards — rendered when the by-id record loaded; the
          professional sections below keep working on their own data
          even if that record fetch was 403 for this role. */}
      {s && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card title="Contact" icon={<Users className="h-4 w-4" />}>
            <Row label="Email" value={s.email} icon={<Mail className="h-3.5 w-3.5" />} />
            <Row label="Phone" value={s.phone} icon={<Phone className="h-3.5 w-3.5" />} />
            <Row label="Guardian" value={s.studentDetails?.guardianName} />
            <Row label="Guardian Phone" value={s.studentDetails?.guardianPhone} />
          </Card>

          <Card title="Hostel" icon={<Home className="h-4 w-4" />}>
            <Row label="Block" value={s.hostelBlock ?? "Day Scholar"} />
            <Row label="Room" value={s.roomNumber} />
            <Row label="Type" value={s.studentDetails?.studentType} />
          </Card>

          <Card title="Academic" icon={<BookOpen className="h-4 w-4" />}>
            <Row label="Year" value={String(s.year ?? "—")} />
            <Row label="Section" value={s.section} />
            <Row label="Department" value={s.department} />
            <Row label="Roll" value={s.roll} />
            <Row label="Branch" value={s.studentDetails?.branch} />
            <Row label="Semester" value={s.studentDetails?.semester} />
          </Card>

          <Card title="Status" icon={<Shield className="h-4 w-4" />}>
            <Row label="Status" value={s.status} />
            <Row label="Gender" value={s.gender} />
            <Row label="Unique ID" value={s.uniqueId} />
          </Card>
        </div>
      )}

      {/* ── Full gate in/out history: last 30 days, or a picked date ── */}
      <MovementHistoryPanel userId={studentId} />

      {/* ── Requests & decisions this student has raised ─────────── */}
      <Card title="Requests & Approvals" icon={<FileText className="h-4 w-4" />}>
        {reqLoading ? (
          <p className="text-xs text-text-muted">Loading…</p>
        ) : (studentRequests?.requests?.length ?? 0) > 0 ? (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {studentRequests!.requests!.map((r) => {
              const approved = r.status?.toUpperCase() === "APPROVED" || r.decision_no != null;
              return (
                <div key={r.id} className="text-xs p-2 rounded-lg border border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{r.workflow_type.replace(/_/g, " ")}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      approved ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                    }`}>{r.status}</span>
                  </div>
                  {r.decision_no ? (
                    <div className="text-text-muted mt-1">
                      Decided {r.decision_no} · {r.decision_timestamp ? new Date(r.decision_timestamp).toLocaleDateString() : ""}
                    </div>
                  ) : (
                    <div className="text-text-muted mt-1">Pending decision</div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-text-muted">No requests on record.</p>
        )}
      </Card>

      {/* ── Activity sections ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card title="Attendance" icon={<Clock className="h-4 w-4" />}>
          {attLoading ? (
            <p className="text-xs text-text-muted">Loading…</p>
          ) : attendance?.totalClasses != null ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-muted">Overall Rate</span>
                <span className="font-bold text-emerald-600">{attendance.attendanceRate ?? "—"}%</span>
              </div>
              <div className="h-2 bg-bg-elevated rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${Math.min(100, attendance.attendanceRate ?? 0)}%` }}
                />
              </div>
              <div className="flex gap-3 text-xs text-text-muted">
                <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> {attendance.presentClasses ?? 0} present</span>
                <span className="flex items-center gap-1"><XCircle className="h-3 w-3 text-rose-600" /> {attendance.absentClasses ?? 0} absent</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-muted">No attendance data.</p>
          )}
        </Card>

        <Card title="Complaints & Issues" icon={<AlertTriangle className="h-4 w-4" />}>
          {complaintsLoading ? (
            <p className="text-xs text-text-muted">Loading…</p>
          ) : (complaints?.items?.length ?? 0) > 0 ? (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {complaints!.items!.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{c.subject ?? c.id}</div>
                    <div className="text-text-muted">{c.date}</div>
                  </div>
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    c.status === "RESOLVED" ? "bg-emerald-100 text-emerald-700" :
                    c.status === "OPEN" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                  }`}>{c.status}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted">No complaints on record.</p>
          )}
        </Card>

        <Card title={isSuspended ? "Movement Stopped" : "Stop / Allow Movements"} icon={isSuspended ? <Lock className="h-4 w-4 text-rose-600" /> : <Unlock className="h-4 w-4" />}>
          {isSuspended ? (
            <div className="space-y-2">
              <p className="text-xs text-text-muted">
                This student's movement is <strong className="text-rose-600">stopped</strong>. Gate check-in is blocked even with valid passes.
              </p>
              <button
                type="button"
                onClick={handleToggleStop}
                disabled={stopBusy}
                className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {stopBusy ? "Allowing…" : <><Unlock className="h-3.5 w-3.5" /> Allow Movements</>}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-text-muted">
                Stop this student's in/out movement. Applies immediately, even with valid gate passes.
              </p>
              <input
                type="text"
                className="w-full rounded border border-input bg-input px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                value={stopReason}
                onChange={(e) => setStopReason(e.target.value)}
                placeholder="Reason (optional, logged for audit)"
              />
              <button
                type="button"
                onClick={handleToggleStop}
                disabled={stopBusy}
                className="w-full rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {stopBusy ? "Stopping…" : <><Lock className="h-3.5 w-3.5" /> Stop Movements</>}
              </button>
            </div>
          )}
          <p className="text-[10px] text-text-muted mt-2">
            Hostel hierarchy only: admin/sysadmin, principal, supervisor
            (campus-wide), deputy warden, hostel manager (their block).
            When stopped, a notification is sent to the student and guardian.
          </p>
        </Card>

        <Card title="In / Out Movements" icon={<ArrowLeftRight className="h-4 w-4" />}>
          {movLoading ? (
            <p className="text-xs text-text-muted">Loading…</p>
          ) : (movements?.movements?.length ?? 0) > 0 ? (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {movements!.movements!.map((m) => {
                const isIn = m.direction?.toUpperCase() === "IN";
                return (
                  <Link
                    key={m.id}
                    href={`/movements/${encodeURIComponent(m.id)}`}
                    className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg border border-border hover:bg-[var(--bg-raised)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isIn ? (
                        <LogIn className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <LogOut className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {m.category ?? (isIn ? "Entered" : "Exited")}
                          {m.reason ? ` · ${m.reason}` : ""}
                        </div>
                        <div className="text-text-muted truncate">{m.location_name ?? "—"} · {new Date(m.timestamp).toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className={`text-[10px] font-semibold ${isIn ? "text-emerald-600" : "text-rose-600"}`}>
                        {isIn ? "IN" : "OUT"}
                      </span>
                      {m.curfew_violation && (
                        <span className="text-[9px] text-rose-600">Curfew</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-text-muted">No movement logs yet.</p>
          )}
        </Card>

        <Card title="Reviews & Ratings" icon={<Star className="h-4 w-4 text-amber-500" />}>
          <p className="text-xs text-text-muted">
            Student reviews of their own classes are shown on the faculty review summary.
            Use the Class Reviews dashboard to see department-wide ratings.
          </p>
          <div className="flex gap-2 pt-2">
            <a href="/hod/class-reviews" className="text-xs text-indigo-600 hover:underline">View Class Reviews</a>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Card({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
        <span className="text-indigo-600">{icon}</span>
        {title}
      </h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Row({ label, value, icon }: { label: string; value?: string | null; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm gap-2">
      <span className="text-text-muted flex items-center gap-1">
        {icon}
        {label}
      </span>
      <span className="text-right">{value || "—"}</span>
    </div>
  );
}
