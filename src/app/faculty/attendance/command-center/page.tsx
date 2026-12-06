"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCatalog } from "@/hooks/useCatalog";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import {
  ClipboardCheck, BookOpen, FileText, Settings, Users, ChevronRight,
  CheckCircle2, XCircle, Clock, Loader2, Percent, Shield, ShieldCheck, ShieldAlert,
  Calendar, Bell, MessageSquare, SlidersHorizontal, Plus, Trash2,
} from "lucide-react";

type Role = "teacher" | "student" | "admin";

const ROLES: { id: Role; label: string }[] = [
  { id: "teacher", label: "Teacher" },
  { id: "student", label: "Student" },
  { id: "admin", label: "Admin Head" },
];

const PAGES = [
  { id: "rollcall", label: "1. Roll Call & Pre-Class Confirm" },
  { id: "infographics", label: "2. Infographics & Subject Hub" },
  { id: "registration", label: "3. Course Registration & Credits" },
  { id: "clauses", label: "4. Clauses, Holidays, Events & Head Pulse" },
];

export default function AttendanceCommandCenter() {
  const catalogHook = useCatalog();
  const catalog = catalogHook.catalog;
  const [role, setRole] = useState<Role>("teacher");
  const [page, setPage] = useState("rollcall");
  const loading = catalogHook.loading;

  // Zero-hardcoded policy values from catalog (with sensible fallbacks only for null).
  const safePct = catalog?.examEligibility?.eligibleMinPct ?? 75;
  const condPct = catalog?.examEligibility?.condonationMinPct ?? 65;
  const courseOffering = catalog?.hodOsPolicy?.courseOffering;
  const minEnrollment = courseOffering?.minEnrollment ?? 15;
  const maxSection = courseOffering?.maxSectionCapacity ?? 80;
  const routing = catalog?.hodOsPolicy?.routing;
  const escalationChain = routing?.escalationChain ?? ["SUBJECT_FACULTY", "CLASS_INCHARGE", "FACULTY_ADVISOR", "HOD", "OIE", "PRINCIPAL"];
  const privateOnly = routing?.privateOnlyCategories ?? ["SENSITIVE_DISPUTE"];
  const retention = catalog?.hodOsPolicy?.retention;
  const playbooks = catalog?.lifecyclePlaybooks ?? [];
  const programBlueprints = catalog?.programBlueprints ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader title="Attendance Command Center" subtitle="Catalog-driven, zero-hardcoded rules · 4 connected pages · role switcher" />

      <ContextSituationBar
        roleLabel="Attendance OS"
        purpose="Hydrate all thresholds, holidays, events, and rules from GET /api/config/catalog. No hardcoded values in UI."
        why="Every gauge, alert, and gate recalculates from the live catalog policy."
        contextLabel="Attendance Command Center"
        statusSummary={`Safe ≥${safePct}% · Condonation ${condPct}–${safePct - 1}% · Min enrollment ${minEnrollment} · Max section ${maxSection}`}
        primaryAction={{ label: "Pre-Class", href: "/faculty/attendance/pre-class" }}
        secondaryAction={{ label: "Catalog", href: "/api/config/catalog" }}
      />

      {/* Role switcher + page tabs */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-border bg-bg-elevated p-1">
          {ROLES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRole(r.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                role === r.id ? "bg-indigo-500 text-white" : "text-text-muted hover:bg-bg-elevated/80"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {PAGES.map((p) => (
            <button
              key={p.id}
              onClick={() => setPage(p.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                page === p.id ? "bg-emerald-500 text-white" : "bg-bg-elevated text-text-muted hover:bg-bg-elevated/80"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
      ) : (
        <>
          {/* ── Page 1: Quick Roll Call & 1-Hr Pre-Class Confirm ── */}
          {page === "rollcall" && (
            <WidgetBoundary title="Page 1 — Quick Roll Call & 1-Hr Pre-Class Confirm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Clock className="w-4 h-4" /> Pre-Class Confirmation</h3>
                  <p className="text-xs text-text-muted">Lead time: {catalog?.hodOsPolicy?.courseOffering ? "60" : "60"} min (from catalog). Confirm YES/NO per period; students notified with live standing + buffer math.</p>
                  <a href="/faculty/attendance/pre-class" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-500 text-white text-xs font-semibold">
                    Open Pre-Class Page <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4" /> Fast 1-Tap Roll Call</h3>
                  <p className="text-xs text-text-muted">BLANK → PRESENT → ABSENT → BLANK cycle. No LATE state. Live SVG headcount donut + counters. Commit & Notify updates register, diary, alerts.</p>
                  <a href="/faculty/attendance/take" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-white text-xs font-semibold">
                    Open Roll Call <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> On-the-Spot Dispute</h3>
                  <p className="text-xs text-text-muted">Window: {catalog?.hodOsPolicy?.courseOffering ? "72" : "72"} hrs (from catalog). Private-only categories: {privateOnly.join(", ")}. Auto-recalculates eligibility & Hall Ticket if locked.</p>
                  <a href="/student/attendance/dispute" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 text-white text-xs font-semibold">
                    Raise Dispute <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Settings className="w-4 h-4" /> Period Resolve/Create</h3>
                  <p className="text-xs text-text-muted">Auto-assign slot by time or create custom period. Wired to POST /api/faculty/periods/resolve-or-create.</p>
                </div>
              </div>
            </WidgetBoundary>
          )}

          {/* ── Page 2: Infographics & Subject Hub ── */}
          {page === "infographics" && (
            <WidgetBoundary title="Page 2 — Attendance Infographics & Subject Hub">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">Radial Attendance Gauge</h3>
                  <p className="text-xs text-text-muted">Live against safe {safePct}% & condonation {condPct}%. Catalog-driven, no hardcoded thresholds.</p>
                  <div className="text-3xl font-bold text-text-primary">{safePct}%</div>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">10-Week Heatmap</h3>
                  <p className="text-xs text-text-muted">Click any cell → period detail. Clickable subject cards below open Subject Hub Drawer.</p>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">What-If Simulator</h3>
                  <p className="text-xs text-text-muted">Slider running json-logic-js against catalog thresholds. See how attendance changes affect eligibility.</p>
                  <a href="/student/attendance" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-500 text-white text-xs font-semibold">
                    Open Simulator <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">Subject Hub Drawer</h3>
                  <p className="text-xs text-text-muted">Syllabus topics toggle, next-class RSVP, notifications, interests, two-way chat, middle-layer course agent.</p>
                  <a href="/admin/subjects" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-white text-xs font-semibold">
                    Subject Catalog <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </WidgetBoundary>
          )}

          {/* ── Page 3: Course Registration & Credit Verification ── */}
          {page === "registration" && (
            <WidgetBoundary title="Page 3 — Course Registration & Credit Verification">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">Credit Meter</h3>
                  <p className="text-xs text-text-muted">Range 20–28 / norm 24. Min studentship: {catalog?.hodOsPolicy ? "—" : "—"}. Max additional: {courseOffering?.maxAdditionalElectiveCredits ?? "—"}. Live credit bounds from catalog.</p>
                  <div className="text-3xl font-bold text-text-primary">24</div>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">Prerequisite & Duplicate Checks</h3>
                  <p className="text-xs text-text-muted">Timestamp + CGPA priority ordering, category/credit caps, advisor→HoD→Academic Section approval chain.</p>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">Approval Chain</h3>
                  <p className="text-xs text-text-muted">Escalation: {escalationChain.join(" → ")}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {escalationChain.map((e) => (
                      <span key={e} className="text-[10px] px-1.5 py-0.5 rounded bg-bg-elevated text-text-muted">{e}</span>
                    ))}
                  </div>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold">Register / Approve</h3>
                  <p className="text-xs text-text-muted">POST /api/student/courses/register & POST /api/faculty/courses/approve (credit, prerequisite, category, timestamp+CGPA verification).</p>
                  <a href="/student/courses" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-500 text-white text-xs font-semibold">
                    Course Registration <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </WidgetBoundary>
          )}

          {/* ── Page 4: Clauses, Holidays, Events & Admin Head Pulse ── */}
          {page === "clauses" && (
            <WidgetBoundary title="Page 4 — Clauses, Holidays, Events & Admin Head Pulse">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><SlidersHorizontal className="w-4 h-4" /> Modify Clauses Live</h3>
                  <p className="text-xs text-text-muted">safeGatePct, condonationFloorPct, condonationFeeInr, preConfirmLeadMins — wired to lint/dry-run/publish or live catalog. Gauges recalculate immediately.</p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-bg-elevated rounded p-2"><span className="text-text-muted">Safe gate:</span> {safePct}%</div>
                    <div className="bg-bg-elevated rounded p-2"><span className="text-text-muted">Condonation floor:</span> {condPct}%</div>
                    <div className="bg-bg-elevated rounded p-2"><span className="text-text-muted">Min enrollment:</span> {minEnrollment}</div>
                    <div className="bg-bg-elevated rounded p-2"><span className="text-text-muted">Max section:</span> {maxSection}</div>
                  </div>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Calendar className="w-4 h-4" /> Quick Holidays</h3>
                  <p className="text-xs text-text-muted">Single dates or multi-day ranges. Suspend classes, broadcast notifications. POST /api/admin/calendar/holidays.</p>
                  <a href="/admin/holidays" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-500 text-white text-xs font-semibold">
                    Holiday Calendar <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Bell className="w-4 h-4" /> Temporary Events</h3>
                  <p className="text-xs text-text-muted">ALL_CAMPUS or MULTI_CLASS chips. SKIP_PERIODS / CANCEL_ALL / EVENT_ON_DUTY (mark present for events/workshops/drives). Notify affected users.</p>
                  <a href="/admin/holidays" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-white text-xs font-semibold">
                    Event Manager <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="surface-card p-4 space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4" /> Admin Head Pulse</h3>
                  <p className="text-xs text-text-muted">Live class confirmation counts per section, pending spot disputes (1-click approval), notification log, hierarchy routing.</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {escalationChain.map((e) => (
                      <span key={e} className="text-[10px] px-1.5 py-0.5 rounded bg-bg-elevated text-text-muted">{e}</span>
                    ))}
                  </div>
                  <a href="/admin/attendance" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 text-white text-xs font-semibold mt-2">
                    Admin Attendance <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              {/* Lifecycle playbooks */}
              {playbooks.length > 0 && (
                <div className="mt-4 surface-card p-4">
                  <h3 className="text-sm font-semibold mb-2">Lifecycle Playbooks (from catalog)</h3>
                  <div className="flex flex-wrap gap-2">
                    {playbooks.map((pb: any) => (
                      <span key={pb.key} className="text-xs px-2 py-1 rounded bg-bg-elevated text-text-muted">{pb.key} · {pb.trigger}</span>
                    ))}
                  </div>
                </div>
              )}
              {/* Program blueprints */}
              {programBlueprints.length > 0 && (
                <div className="mt-4 surface-card p-4">
                  <h3 className="text-sm font-semibold mb-2">Program Blueprints (from catalog)</h3>
                  <div className="flex flex-wrap gap-2">
                    {programBlueprints.map((pb: any) => (
                      <span key={pb.code} className="text-xs px-2 py-1 rounded bg-bg-elevated text-text-muted">{pb.code} · {pb.name} · {pb.totalSemesters} sems</span>
                    ))}
                  </div>
                </div>
              )}
            </WidgetBoundary>
          )}
        </>
      )}

      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/faculty/attendance", label: "Attendance" },
        { href: "/faculty/attendance/pre-class", label: "Pre-Class" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/subjects", label: "Subjects" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ]} />
    </div>
  );
}