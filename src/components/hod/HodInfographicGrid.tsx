"use client";

import { useState } from "react";
import { CheckCircle2, Users, BarChart3, Clock, BookOpen, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface InfoCard {
  id: string;
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  tone: string;
  detail: { title: string; body: React.ReactNode };
}

export function HodInfographicGrid({ state }: { state: any }) {
  const [open, setOpen] = useState<string | null>(null);

  const deptSummary = state?.deptSummary ?? { sections: [], totalStudents: 0, eligibility: { eligible: 0, condonationRequired: 0, detained: 0, total: 0, hasAttendanceData: false } };
  const approvals = state?.approvals ?? { labSwaps: 0, classReschedules: 0, leaveDelegations: 0 };
  const facultyRoster = state?.facultyRoster ?? [];
  const sections = deptSummary.sections ?? [];

  const totalStudents = deptSummary.totalStudents ?? 0;
  const eligibility = deptSummary.eligibility ?? { eligible: 0, condonationRequired: 0, detained: 0, total: 0, hasAttendanceData: false };
  const eligiblePct = eligibility.total ? Math.round((eligibility.eligible / eligibility.total) * 100) : 0;
  const approvalCount = (approvals.labSwaps ?? 0) + (approvals.classReschedules ?? 0) + (approvals.leaveDelegations ?? 0);

  const cards: InfoCard[] = [
    {
      id: "eligibility",
      label: "Eligibility Health",
      value: `${eligiblePct}%`,
      sub: `${eligibility.eligible} safe · ${eligibility.condonationRequired} condonation · ${eligibility.detained} detained`,
      icon: <BarChart3 className="h-4 w-4" />,
      tone: "text-emerald-600",
      detail: {
        title: "Eligibility health",
        body: (
          <div className="space-y-2">
            <div className="flex h-3 overflow-hidden rounded-full bg-bg-elevated">
              <div className="bg-emerald-500" style={{ width: `${eligiblePct}%` }} />
              <div className="bg-amber-500" style={{ width: `${Math.round((eligibility.condonationRequired / Math.max(1, eligibility.total)) * 100)}%` }} />
              <div className="bg-rose-500" style={{ width: `${Math.round((eligibility.detained / Math.max(1, eligibility.total)) * 100)}%` }} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded border p-2 text-center">
                <div className="font-bold text-emerald-600">{eligibility.eligible}</div>
                <div className="text-text-muted">Safe</div>
              </div>
              <div className="rounded border p-2 text-center">
                <div className="font-bold text-amber-600">{eligibility.condonationRequired}</div>
                <div className="text-text-muted">Condonation</div>
              </div>
              <div className="rounded border p-2 text-center">
                <div className="font-bold text-rose-600">{eligibility.detained}</div>
                <div className="text-text-muted">Detained</div>
              </div>
            </div>
          </div>
        ),
      },
    },
    {
      id: "approvals",
      label: "Pending Approvals",
      value: `${approvalCount}`,
      sub: `${approvals.labSwaps ?? 0} lab · ${approvals.classReschedules ?? 0} reschedule · ${approvals.leaveDelegations ?? 0} leave`,
      icon: <Clock className="h-4 w-4" />,
      tone: "text-amber-600",
      detail: {
        title: "Pending approvals",
        body: (
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span>Lab swaps</span>
              <span className="font-semibold">{approvals.labSwaps ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Class reschedules</span>
              <span className="font-semibold">{approvals.classReschedules ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Leave delegations</span>
              <span className="font-semibold">{approvals.leaveDelegations ?? 0}</span>
            </div>
          </div>
        ),
      },
    },
    {
      id: "faculty",
      label: "Faculty Roster",
      value: `${facultyRoster.length}`,
      sub: `${totalStudents} students across ${sections.length} sections`,
      icon: <Users className="h-4 w-4" />,
      tone: "text-indigo-600",
      detail: {
        title: "Faculty & sections",
        body: (
          <div className="space-y-2 text-sm">
            {sections.map((s: { year: number; section: string; students: number }) => (
              <div key={`${s.year}-${s.section}`} className="flex items-center justify-between">
                <span>Year {s.year} · {s.section}</span>
                <span className="font-semibold">{s.students} students</span>
              </div>
            ))}
          </div>
        ),
      },
    },
    {
      id: "classes",
      label: "Department Classes",
      value: `${sections.length}`,
      sub: "sections active this term",
      icon: <BookOpen className="h-4 w-4" />,
      tone: "text-sky-600",
      detail: {
        title: "Department sections",
        body: (
          <div className="space-y-1 text-sm">
            {sections.map((s: { year: number; section: string; students: number }) => (
              <div key={`${s.year}-${s.section}`} className="flex items-center justify-between">
                <span>Year {s.year} · Section {s.section}</span>
                <span className="font-semibold">{s.students} students</span>
              </div>
            ))}
          </div>
        ),
      },
    },
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setOpen(c.id)}
            className="group rounded-xl border border-border bg-surface p-4 text-left hover:shadow-md transition-shadow"
          >
            <div className={`flex items-center gap-2 text-xs font-medium text-text-secondary`}>
              {c.icon}
              {c.label}
            </div>
            <div className={`text-2xl font-bold ${c.tone} mt-1`}>{c.value}</div>
            <p className="text-[11px] text-text-muted mt-1 truncate">{c.sub}</p>
            <div className="mt-2 flex items-center gap-1 text-[10px] text-indigo-600 group-hover:underline">
              <Star className="h-2.5 w-2.5" /> View details
            </div>
          </button>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setOpen(null)}>
          <div className="bg-surface rounded-xl p-6 max-w-md w-full mx-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{cards.find((c) => c.id === open)?.detail.title}</h3>
              <button type="button" onClick={() => setOpen(null)} className="text-text-muted hover:text-text-primary">✕</button>
            </div>
            {cards.find((c) => c.id === open)?.detail.body}
            <button
              type="button"
              onClick={() => setOpen(null)}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
