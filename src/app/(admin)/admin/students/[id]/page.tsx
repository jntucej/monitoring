"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft, User, Mail, Phone, Building2, Home, Clock,
  ShieldCheck, GraduationCap,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { EmptyState } from "@/components/shared/EmptyState";
import { SectionCard } from "@/components/admin/shared/SectionCard";
import { StudentInfographicPanel } from "@/components/shared/StudentInfographicPanel";
import { getAuthHeaders } from "@/lib/utils";
import Link from "next/link";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface HistoryItem {
  direction?: string;
  gate?: string;
  timestamp?: string;
  status?: string;
  note?: string;
}

/**
 * /admin/students/[id] — full student drill-down. Pulls the live
 * /api/persons/[uniqueId] record + /api/persons/[uniqueId]/history movement log
 * and surfaces flags, guardian link, and campus state. The list page's row
 * click now lands here instead of a floating drawer.
 */
export default function AdminStudentDetailPage() {
  return (
    
      <AdminStudentDetail />
    
    

  );
}

function AdminStudentDetail() {
  const { id } = useParams<{ id: string }>();

  const [record, setRecord] = useState<any | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editYear, setEditYear] = useState("");
  const [editSection, setEditSection] = useState("");
  const [assignError, setAssignError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    const headers = getAuthHeaders();
    setLoading(true);
    Promise.all([
      fetch(`/api/persons/${encodeURIComponent(id)}`, { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`/api/persons/${encodeURIComponent(id)}/history?limit=20`, { headers, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([rec, hist]) => {
      if (!alive) return;
      const histArr = Array.isArray(hist?.data?.history)
        ? hist.data.history
        : Array.isArray(hist?.data)
          ? hist.data
          : Array.isArray(hist?.data?.items)
            ? hist.data.items
            : [];
      setRecord(rec?.data ?? rec);
      setHistory(histArr);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [id]);

  const startEdit = () => {
    setEditYear(person?.year != null ? String(person.year) : "");
    setEditSection(person?.section ?? "");
    setAssignError(null);
    setEditing(true);
  };

  const handleSaveAssign = async () => {
    setSaving(true);
    setAssignError(null);
    try {
      const body: Record<string, unknown> = {};
      if (editYear.trim()) body.year = Number(editYear);
      if (editSection.trim()) body.section = editSection.trim();
      const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setAssignError(errBody?.error?.message ?? `Save failed (${res.status}). Check the class exists and allotment rules.`);
        return;
      }
      if (res.ok) {
        setEditing(false);
        // reload
        const rec = await fetch(`/api/persons/${encodeURIComponent(id)}`, { headers: getAuthHeaders(), cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (rec) setRecord(rec?.data ?? rec);
      }
    } finally {
      setSaving(false);
    }
  };

  const person: any = record?.person ?? record;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Full record, movement history, flags, and guardian link"
        why="Edit fields here with care — attendance % and pass eligibility update live for that student."
        contextLabel="Full record, movement history, flags, and guardian link"
        statusSummary="Review current full record, movement history, flags, and guardian link state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PageHeader
        title="Student Profile"
        subtitle="Full record, movement history, flags, and guardian link"
        breadcrumb={[
          { label: "Students", href: "/admin/students" },
          { label: person?.fullName ?? id ?? "Detail", href: "/admin/students" },
        ]}
      />

      {!loading && !person ? (
        <WidgetBoundary title="Not found">
          <EmptyState
            title="Record not found"
            description={`No student matched the id "${id}". The roster may have changed since this link was opened.`}
          />
        </WidgetBoundary>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Identity card */}
          <div className="lg:col-span-1">
            <SectionCard title="Identity" showHeader={false}>
              <div className="text-center space-y-3">
                <div className="w-24 h-24 mx-auto rounded-full bg-action-primary/10 flex items-center justify-center text-3xl font-black text-action-primary ring-2 ring-action-primary/25">
                  {(person?.fullName ?? person?.name ?? "S")
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w: string) => w[0]?.toUpperCase())
                    .join("")}
                </div>
                <div>
                  <p className="text-lg font-bold text-text-primary">
                    {person?.fullName ?? person?.name ?? "Student"}
                  </p>
                  <p className="font-mono text-xs text-text-muted">{id}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    (person?.status ?? "ACTIVE").startsWith("ACTIVE")
                      ? "bg-emerald-500/10 text-action-success border border-emerald-500/30"
                      : "bg-rose-500/10 text-action-danger border border-rose-500/30"
                  }`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {person?.status ?? "UNKNOWN"}
                </span>
              </div>
            </SectionCard>
          </div>

          {/* Detail grid */}
          <div className="lg:col-span-2 space-y-4">
            <SectionCard title="Profile details">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Fact label="Email" value={person?.email} icon={Mail} />
                <Fact label="Phone" value={person?.phone} icon={Phone} />
                <Fact label="Department" value={person?.department ?? person?.departmentId} icon={Building2} />
                <Fact label="Course / Year" value={person?.course ? `${person.course} · Y${person.year ?? ""}` : undefined} icon={GraduationCap} />
                <Fact label="Hostel" value={person?.hostelBlock ? `${person.hostelBlock} · ${person.roomNumber ?? "—"}` : undefined} icon={Home} />
                <Fact label="Guardian" value={person?.guardianId ? "Linked" : "Not linked"} icon={User} />
              </div>
            </SectionCard>

            <SectionCard title="Assign to class">
              {editing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-text-muted mb-1">Year</label>
                      <input
                        type="number"
                        className="w-full rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={editYear}
                        onChange={(e) => setEditYear(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-text-muted mb-1">Section</label>
                      <input
                        className="w-full rounded border border-input bg-input px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        value={editSection}
                        onChange={(e) => setEditSection(e.target.value)}
                      />
                    </div>
                  </div>
                  {assignError && (
                    <div className="text-xs px-2 py-1.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-600">
                      {assignError}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveAssign}
                      className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {saving ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="rounded border border-border bg-bg-surface px-3 py-1.5 text-xs text-text-muted hover:bg-bg-elevated"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-text-primary">{person?.year != null ? `Y${person.year}` : "—"}</span>
                  <span className="text-text-muted">{person?.section ? `· ${person.section}` : ""}</span>
                  <button
                    type="button"
                    onClick={startEdit}
                    className="rounded border border-border bg-bg-surface px-2 py-1 text-xs text-text-muted hover:bg-bg-elevated"
                  >
                    Edit
                  </button>
                </div>
              )}
            </SectionCard>

            {/* Movement history */}
            <SectionCard title="Movement history" description="Recent in/out scans">
              {history.length === 0 ? (
                <EmptyState title="No recent movement" description="No in/out scans recorded yet for this student." />
              ) : (
                <ul className="divide-y divide-border">
                  {history.map((h, i) => (
                    <li key={i} className="flex items-center gap-3 py-2.5 text-sm">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          h.direction === "IN" ? "bg-action-success" : "bg-action-danger"
                        }`}
                      />
                      <span className="font-mono text-text-primary">
                        {h.direction === "IN" ? "IN" : h.direction === "OUT" ? "OUT" : h.direction}
                      </span>
                      <span className="text-text-muted">{h.gate ?? "—"}</span>
                      <span className="ml-auto text-xs text-text-muted flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {h.timestamp ? new Date(h.timestamp).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <div className="flex">
              <Link
                href="/admin/students"
                className="surface-card inline-flex items-center gap-2 text-xs font-semibold text-text-secondary hover:text-text-primary px-3 py-2">
                <ArrowLeft className="w-3.5 h-3.5" /> Back to roster
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Infographic: attendance verdict + presence + complaints + residence */}
      {person && (
        <WidgetBoundary title="Infographic">
          <StudentInfographicPanel studentId={person.id} />
        </WidgetBoundary>
      )}

      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/attendance", label: "Attendance" },
        { href: "/admin/faculty", label: "Faculty" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ]} />
    </div>
  );
}

function Fact({
  label, value, icon: Icon,
}: { label: string; value?: string | null; icon: typeof User }) {
  return (
    <div>
      <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
        <Icon className="w-3.5 h-3.5" /> {label}
      </p>
      <p className="text-sm text-text-primary mt-0.5">{value || "—"}</p>
    </div>
  );
}
