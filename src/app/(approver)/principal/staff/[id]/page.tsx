"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageLoading } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";
import {
  User, Mail, Phone, Briefcase, Calendar,
  Shield, Clock, FileText, ChevronRight,
} from "lucide-react";
import { MovementHistoryPanel } from "@/components/principal/MovementHistoryPanel";

/* Per-staff/faculty record for the Principal surface.
   GET /api/principal/staff/:id — professional-role UUID-keyed read.
   The page degrades gracefully when the record is unavailable: every
   section shows an honest "no data" state, never a fabricated value. */

interface StaffRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  uniqueId?: string;
  employeeId?: string;
  designation: string | null;
  staffCategory: string | null;
  isHod: boolean;
  role: string | null;
  status: string;
  joiningDate: string | null | undefined;
  department: string | null;
}

interface AttendanceTodayRecord {
  records?: Array<{
    id: string;
    status: "INSIDE" | "OUTSIDE" | "ABSENT";
    firstInTime: string | null;
    punctualityStatus?: string;
    recentLogs?: Array<{ id: string; timestamp: string; direction: string; gate: string }>;
  }>;
}

function useFetch<T>(url: string | null, enabled: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !url) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await fetch(url, { headers: { ...getAuthHeaders() } });
        const json = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? `HTTP ${res.status}`);
          setData(null);
        } else {
          setData((json?.data ?? json) as T);
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Request failed");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [url, enabled]);

  return { data, loading, error };
}

function statusChip(status: string | null | undefined) {
  const s = (status ?? "").toUpperCase();
  if (s === "ACTIVE") return "bg-emerald-100 text-emerald-700";
  if (s === "SUSPENDED" || s === "LOCKED") return "bg-rose-100 text-rose-700";
  if (s === "DISABLED" || s === "DEPROVISIONED") return "bg-amber-100 text-amber-700";
  return "bg-bg-elevated text-text-muted";
}

function fmtJoining(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function PrincipalStaffDetailPage() {
  const { id } = useParams<{ id: string }>();
  const staffId = decodeURIComponent(id ?? "");

  const { data: staff, loading: recordLoading, error: recordError } =
    useFetch<StaffRecord>(staffId ? `/api/principal/staff/${staffId}` : null, true);

  // Today's gate presence + recent log (per-user, from the staff attendance ledger)
  const { data: staffAtt, loading: attLoading } = useFetch<{
    records?: Array<{
      id: string;
      status: "INSIDE" | "OUTSIDE" | "ABSENT";
      firstInTime: string | null;
      punctualityStatus?: string;
      recentLogs?: Array<{ id: string; timestamp: string; direction: string; gate: string }>;
    }>;
  }>(
    "/api/staff/attendance",
    !recordLoading && !!staffId,
  );
  const today = staffAtt?.records?.find((r) => r.id === staffId) ?? null;
  const movements = today?.recentLogs ?? [];

  if (recordLoading) {
    return (
      <div className="space-y-4">
        <PageLoading />
      </div>
    );
  }

  const s = staff;

  return (
    <div className="space-y-4">
      {/* Breadcrumb / back */}
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <Link href="/principal/staff" className="text-action-primary hover:underline">Staff Register</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-text-primary">{s?.name ?? "Loading…"}</span>
      </div>

      {/* Error state — honest, not fabricated */}
      {recordError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <p className="font-medium">Could not load this staff record.</p>
          <p className="mt-1 text-rose-600">{recordError}</p>
          <p className="mt-1 text-rose-500">
            The sections below may still show available data where the individual APIs are reachable.
          </p>
        </div>
      )}

      {/* Header */}
      <div className="rounded-xl border border-border bg-surface p-6 flex items-start gap-4">
        <div className="h-14 w-14 rounded-full bg-indigo-100 flex items-center justify-center text-xl font-bold text-indigo-700 shrink-0">
          {(s?.name ?? "?").charAt(0).toUpperCase()}
        </div>
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-text-primary">{s?.name ?? "—"}</h1>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusChip(s?.status)}`}>
              {s?.status ?? "—"}
            </span>
            {s?.isHod && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">HOD</span>
            )}
          </div>
          <p className="text-sm text-text-muted truncate">
            {[s?.designation, s?.department, s?.role]
              .filter(Boolean)
              .join(" · ") || "No designation on record"}
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3 w-3" />
              {s?.staffCategory ? String(s.staffCategory).replace(/_/g, " ") : "No category"}
            </span>
            {s?.employeeId && (
              <span className="inline-flex items-center gap-1 font-mono">
                <User className="h-3 w-3" /> {s.employeeId}
              </span>
            )}
            {s?.uniqueId && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Shield className="h-3 w-3" /> {s.uniqueId}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Detail grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Contact */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
            <User className="h-4 w-4 text-indigo-600" /> Contact
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted flex items-center gap-1.5 text-xs"><Mail className="h-3.5 w-3.5" /> Email</dt>
              <dd className="truncate text-right text-text-primary">{s?.email || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted flex items-center gap-1.5 text-xs"><Phone className="h-3.5 w-3.5" /> Phone</dt>
              <dd className="text-right text-text-primary">{s?.phone || "—"}</dd>
            </div>
          </dl>
        </section>

        {/* Employment */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
            <Briefcase className="h-4 w-4 text-indigo-600" /> Employment
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted text-xs">Designation</dt>
              <dd className="text-right text-text-primary">{s?.designation || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted text-xs">Department</dt>
              <dd className="text-right text-text-primary">{s?.department || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted text-xs">Role</dt>
              <dd className="text-right text-text-primary capitalize">{s?.role || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-text-muted flex items-center gap-1.5 text-xs"><Calendar className="h-3.5 w-3.5" /> Joined</dt>
              <dd className="text-right text-text-primary">{fmtJoining(s?.joiningDate)}</dd>
            </div>
          </dl>
        </section>

        {/* Attendance (today's gate presence) */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
            <Clock className="h-4 w-4 text-indigo-600" /> Today's Presence
          </h2>
          {attLoading ? (
            <p className="text-xs text-text-muted">Loading…</p>
          ) : today ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    today.status === "INSIDE"
                      ? "bg-emerald-500/15 text-emerald-600"
                      : today.status === "OUTSIDE"
                        ? "bg-sky-500/15 text-sky-600"
                        : "bg-rose-500/15 text-rose-600"
                  }`}
                >
                  {today.status === "INSIDE" ? ("On campus") : today.status === "OUTSIDE" ? ("Checked out") : ("Not checked in")}
                </span>
                {today.firstInTime && (
                  <span className="text-xs text-text-muted">First in {today.firstInTime}</span>
                )}
              </div>
              {today.punctualityStatus && (
                <p className="text-xs text-text-muted">
                  Punctuality: <span className={today.punctualityStatus === "LATE" ? "text-amber-600 font-semibold" : "text-emerald-600 font-semibold"}>{today.punctualityStatus.replace("_", " ").toLowerCase()}</span>
                </p>
              )}
              <p className="text-[10px] text-text-muted">Source: gate scan ledger · today</p>
            </div>
          ) : (
            <p className="text-xs text-text-muted">No gate record for this person today.</p>
          )}
        </section>

        {/* Recent gate movements */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
            <FileText className="h-4 w-4 text-indigo-600" /> Recent Gate Activity
          </h2>
          {attLoading ? (
            <p className="text-xs text-text-muted">Loading…</p>
          ) : movements.length > 0 ? (
            <ul className="space-y-2 max-h-48 overflow-y-auto">
              {movements.map((m) => {
                const isIn = (m.direction ?? "").toUpperCase() === "IN";
                return (
                  <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          isIn ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {isIn ? "IN" : "OUT"}
                      </span>
                      <span className="truncate text-text-primary">{m.gate}</span>
                    </div>
                    <span className="text-text-muted shrink-0">{m.timestamp}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-text-muted">No gate movements recorded today.</p>
          )}
        </section>
      </div>

      {/* Historical gate in/out — pick a date for that day's punch in/out */}
      <MovementHistoryPanel userId={staffId} />

      {/* Links to related registers */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link
          href="/principal/staff"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          ← Back to Staff Register
        </Link>
        <Link
          href="/principal/people/presence"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          Live Presence Map
        </Link>
        <Link
          href="/principal/people/attendance"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          Staff Attendance
        </Link>
      </div>
    </div>
  );
}
