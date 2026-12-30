"use client";

/**
 * VpStaffDetailInner — VP per-staff record body. Mirrors /principal/staff/[id]:
 * profile header + contact + employment + today's presence, then the shared
 * MovementHistoryPanel (gate in/out infographics with date picker).
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  User, Mail, Phone, Briefcase, Calendar,
  Shield, Clock, FileText, ChevronRight,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { MovementHistoryPanel } from "@/components/principal/MovementHistoryPanel";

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

export function VpStaffDetailInner({ staffId }: { staffId: string }) {
  const { data: staff, loading, error: recordError } =
    useFetch<StaffRecord>(staffId ? `/api/principal/staff/${staffId}` : null, true);

  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-surface p-6 text-xs text-text-muted">
        Loading staff record…
      </div>
    );
  }

  const s = staff;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <Link href="/vice-principal/presence" className="text-action-primary hover:underline">Staff Presence</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-text-primary">{s?.name ?? "—"}</span>
      </div>

      {recordError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <p className="font-medium">Could not load this staff record.</p>
          <p className="mt-1 text-rose-600">{recordError}</p>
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
            {[s?.designation, s?.department, s?.role].filter(Boolean).join(" · ") || "No designation on record"}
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
      </div>

      {/* Full gate in/out history — pick a date for that day's punch in/out */}
      <MovementHistoryPanel userId={staffId} />
    </div>
  );
}
