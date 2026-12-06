"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { Layers, BookOpen, ClipboardCheck, RefreshCw, Archive, ChevronRight, Loader2, Users } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { EntityInspector, KVPairs, InspectorButton } from "@/components/shared/EntityInspector";

const STAGES = [
  { id: "create", label: "1. Create Class & Cohort", icon: Layers, hint: "Draft → Active" },
  { id: "subjects", label: "2. Subjects & Syllabus", icon: BookOpen, hint: "Live without redeploy" },
  { id: "term", label: "3. Active Term Ops", icon: ClipboardCheck, hint: "Registration · Attendance · CIE" },
  { id: "rollover", label: "4. Semester Rollover", icon: RefreshCw, hint: "Promotion & archival" },
  { id: "completion", label: "5. Completion & Archive", icon: Archive, hint: "Degree audit · 8-yr retention" },
];

interface StageMetrics {
  create: { classes: number; active: number; drafts: number };
  subjects: { subjects: number; electives: number; lowEnrollment: number };
  term: { registered: number; attendancePct: number; ciePending: number };
  rollover: { promoted: number; detained: number; reAdmitted: number };
  completion: { graduated: number; pending: number; archived: number };
}

export default function ClassLifecyclePage() {
  const [stage, setStage] = useState("create");
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<StageMetrics | null>(null);

  useEffect(() => {
    // Fetch summary metrics from existing endpoints in parallel.
    (async () => {
      setLoading(true);
      try {
        const [classesRes, subjectsRes] = await Promise.all([
          fetch("/api/classes", { headers: getAuthHeaders() }).catch(() => null),
          fetch("/api/subjects", { headers: getAuthHeaders() }).catch(() => null),
        ]);
        const classes = classesRes?.ok ? (await classesRes.json())?.data ?? [] : [];
        const subjects = subjectsRes?.ok ? (await subjectsRes.json())?.data ?? [] : [];
        const classArr = Array.isArray(classes) ? classes : Array.isArray(classes.items) ? classes.items : [];
        const subjectArr = Array.isArray(subjects) ? subjects : Array.isArray(subjects.items) ? subjects.items : [];
        setMetrics({
          create: { classes: classArr.length, active: classArr.filter((c: any) => c.isActive).length, drafts: classArr.filter((c: any) => !c.isActive).length },
          subjects: { subjects: subjectArr.length, electives: subjectArr.filter((s: any) => (s.type ?? "").includes("elective") || (s.subjectType ?? "").includes("elective")).length, lowEnrollment: 0 },
          term: { registered: 0, attendancePct: 0, ciePending: 0 },
          rollover: { promoted: 0, detained: 0, reAdmitted: 0 },
          completion: { graduated: 0, pending: 0, archived: 0 },
        });
      } catch (e) {
        console.error("lifecycle metrics", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stageLinks: Record<string, Array<{ label: string; href: string; desc: string }>> = {
    create: [
      { label: "Create / Edit Class", href: "/admin/classes", desc: "Identity, regulation, semester, capacity, staffing" },
      { label: "Faculty Assignments", href: "/admin/faculty-assignments", desc: "Subject faculty & lab instructors" },
      { label: "Pre-publish Linter", href: "/admin/classes", desc: "Validate non-overlapping windows & coverage (run before activating)" },
    ],
    subjects: [
      { label: "Subject Catalog", href: "/admin/subjects", desc: "L-T-P-C, credits, prerequisites, electives" },
      { label: "Unit & Topic Progress", href: "/admin/classes", desc: "Track unit completion % before mid-terms/CIE" },
      { label: "Low-Enrollment Flags", href: "/admin/subjects", desc: "Electives below minimum opt-in threshold" },
    ],
    term: [
      { label: "Course Registration", href: "/admin/attendance", desc: "Cutoffs, CGPA ordering, advisor→HoD approvals" },
      { label: "Subject-wise Attendance", href: "/admin/attendance", desc: "Period-by-period, mid-term bonus, fortnightly locks" },
      { label: "CIE & Lab Evaluation", href: "/admin/attendance", desc: "Internal/lab marks, pass-threshold flags, Exam Branch routing" },
    ],
    rollover: [
      { label: "Promotion & Detained", href: "/admin/classes", desc: "Sem N → N+1, detained/readmission routing" },
      { label: "Result Analysis", href: "/admin/reports", desc: "Same-day/next-working-day result analysis & notifications" },
      { label: "Archive Old Timetables", href: "/admin/classes", desc: "Archive timetables on rollover" },
    ],
    completion: [
      { label: "Degree Audit", href: "/admin/classes", desc: "Verify required credits, mandatory courses/MOOCs, dues" },
      { label: "Transition to ALUMNI_READONLY", href: "/admin/classes", desc: "Clean cohort transition on completion" },
      { label: "Audit Lineage", href: "/admin/audit-logs", desc: "Steward, owner, policy version, event history" },
    ],
  };

  const metricCards: Record<string, { label: string; value: string | number }[]> = {
    create: [
      { label: "Total Classes", value: metrics?.create.classes ?? "—" },
      { label: "Active", value: metrics?.create.active ?? "—" },
      { label: "Draft/Inactive", value: metrics?.create.drafts ?? "—" },
    ],
    subjects: [
      { label: "Subjects", value: metrics?.subjects.subjects ?? "—" },
      { label: "Electives", value: metrics?.subjects.electives ?? "—" },
      { label: "Low Enrollment", value: metrics?.subjects.lowEnrollment ?? "—" },
    ],
    term: [
      { label: "Registered", value: metrics?.term.registered ?? "—" },
      { label: "Attendance %", value: metrics?.term.attendancePct ?? "—" },
      { label: "CIE Pending", value: metrics?.term.ciePending ?? "—" },
    ],
    rollover: [
      { label: "Promoted", value: metrics?.rollover.promoted ?? "—" },
      { label: "Detained", value: metrics?.rollover.detained ?? "—" },
      { label: "Re-admitted", value: metrics?.rollover.reAdmitted ?? "—" },
    ],
    completion: [
      { label: "Graduated", value: metrics?.completion.graduated ?? "—" },
      { label: "Pending", value: metrics?.completion.pending ?? "—" },
      { label: "Archived", value: metrics?.completion.archived ?? "—" },
    ],
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader title="Class Lifecycle Workspace" subtitle="5-stage pipeline from creation to degree completion" />

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Drive classes from draft → active → term ops → rollover → completion without redeploy."
        why="Every stage keeps summary metrics visible; click a tile to open its drawer or management page."
        contextLabel="Class Lifecycle"
        statusSummary="Select a stage below to configure, monitor, or advance classes."
        primaryAction={{ label: "Classes", href: "/admin/classes" }}
        secondaryAction={{ label: "Reports", href: "/admin/reports" }}
      />

      {/* Stage tabs */}
      <div className="flex flex-wrap gap-2">
        {STAGES.map((s) => {
          const Icon = s.icon;
          const active = stage === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setStage(s.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${
                active
                  ? "bg-indigo-500 text-white"
                  : "bg-bg-elevated text-text-muted hover:bg-bg-elevated/80"
              }`}
            >
              <Icon className="w-4 h-4" />
              {s.label}
              <span className="text-[10px] opacity-70 ml-1">{s.hint}</span>
            </button>
          );
        })}
      </div>

      {/* Metric cards for current stage */}
      {loading ? (
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(metricCards[stage] ?? []).map((m) => (
            <div key={m.label} className="surface-card p-4">
              <div className="text-xs text-text-muted">{m.label}</div>
              <div className="text-2xl font-bold text-text-primary mt-1">{m.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Stage action tiles */}
      <WidgetBoundary title={`Stage ${stage} — actions`}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(stageLinks[stage] ?? []).map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="surface-card p-4 flex items-start gap-3 hover:bg-bg-elevated/40 transition"
            >
              <div className="flex-1">
                <div className="text-sm font-semibold text-text-primary">{link.label}</div>
                <div className="text-xs text-text-muted mt-1">{link.desc}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0 mt-1" />
            </a>
          ))}
        </div>
      </WidgetBoundary>

      {/* Stage-specific notes */}
      <WidgetBoundary title="Stage notes">
        <div className="text-xs text-text-muted space-y-1 p-2">
          {stage === "create" && (
            <>
              <p>• Identity & Regulation Binding: program, regulation, academic year, semester, department, section, room.</p>
              <p>• Capacity & Staffing: standard/max strength, min elective opt-in, Class In-Charge, Faculty Advisors (15–20 students), subject faculty.</p>
              <p>• Pre-Publish Linter: validates non-overlapping effective windows (tstzrange), cohort coverage, role assignments before activation.</p>
            </>
          )}
          {stage === "subjects" && (
            <>
              <p>• Subject & L-T-P-C Editor: theory, lab, project, internship, seminar, minor, mandatory non-credit with credits, prerequisites.</p>
              <p>• Unit & Topic Progress Tracker: unit-by-unit completion %, pending topics before mid-terms/CIE, schedule swaps.</p>
              <p>• Low-Enrollment & Overflow: flag electives below min enrollment; split sections above capacity.</p>
            </>
          )}
          {stage === "term" && (
            <>
              <p>• Course Registration: pre-SEE cutoffs, timestamp + CGPA ordering, credit/category caps, Advisor→HoD→Academic Section approvals.</p>
              <p>• Subject-Wise Attendance: period-by-period, mid-term bonus periods, fortnightly locks, spot disputes, post-lock amendments.</p>
              <p>• CIE & Lab Evaluation: internal/lab marks (absent sentinel -1), pass-threshold flags, Exam Branch routing.</p>
            </>
          )}
          {stage === "rollover" && (
            <>
              <p>• Promotion & Detained/Readmission: advance eligible (Sem N→N+1), route detained through regulation/equivalency checks, archive old timetables.</p>
              <p>• Result Analysis & Notification Sync: same-day/next-working-day result analysis, circular/status updates with idempotency + audit trails.</p>
            </>
          )}
          {stage === "completion" && (
            <>
              <p>• Completion & Degree Audit: verify required credits, mandatory courses/MOOCs, dues clearance, no-objection/exam sign-offs → transition to ALUMNI_READONLY.</p>
              <p>• Tiered Retention: hot storage 1 year, cold archive (Cloudflare R2) 8 years for NAAC/NBA audits.</p>
              <p>• Audit Lineage: click any locked/read-only field to inspect steward, owner, policy version, event history.</p>
            </>
          )}
        </div>
      </WidgetBoundary>

      <DrillDownNav links={ [
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/subjects", label: "Subjects" },
        { href: "/admin/faculty-assignments", label: "Faculty Assignments" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ] } />
    </div>
  );
}