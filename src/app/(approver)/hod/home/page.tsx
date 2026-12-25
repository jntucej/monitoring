"use client";

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { useHodRetention } from "@/stores/hodRetentionStore";
import { useHodStreak } from "@/hooks/useHodStreak";
import { MorningBrief } from "@/components/shared/MorningBrief";
import { PeoplePresencePanel } from "@/components/shared/PeoplePresencePanel";
import { StudentSpotlightStrip } from "@/components/shared/StudentSpotlightStrip";
import { StreakBadge } from "../_retention/StreakBadge";
import { BetweenClasses, type ScheduleSlot } from "../_retention/BetweenClasses";
import { FocusZone, type FocusItem } from "../_retention/FocusZone";
import { FocusMode } from "../_retention/FocusMode";
import { DepartmentPulse } from "../_retention/DepartmentPulse";
import { FacultyCare } from "../_retention/FacultyCare";
import { ImpactCard } from "../_retention/ImpactCard";
import { LiveClassCard } from "@/components/shared/LiveClassCard";
import { Scorecard } from "../_retention/Scorecard";
import { WinFeed } from "../_retention/WinFeed";
import { InsightCard } from "../_retention/InsightCard";
import { DeptClassReviewsCard } from "@/components/hod/DeptClassReviewsCard";
import { DepartmentWorkforceCard } from "@/components/hod/DepartmentWorkforceCard";
import { UpcomingPreview, type UpcomingItem } from "../_retention/UpcomingPreview";
import { CelebrateOverlay } from "../_retention/CelebrateOverlay";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/shared/PageHeader";
import { CustomRoleGreeting } from "@/components/nav/CustomRoleGreeting";
import { useAuthStore } from "@/stores/authStore";
import { PreferencesCard } from "@/components/hod/PreferencesCard";
import { RoleOnboarding } from "@/components/RoleOnboarding";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { LivePulseStrip } from "@/components/shared/LivePulseStrip";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { KVPairs, ActionRow, InspectorButton } from "@/components/shared/EntityInspector";

interface PriorityItem {
  id: string;
  ticket: string;
  subject: string;
  slaDeadline: string | null;
  age: string;
  href: string;
  impactedStudents: number;
}

interface HodOverviewData {
  requestedDepartment?: string | null;
  departments?: { code: string; name: string }[];
  counts: {
    pending: number;
    escalated: number;
    overdue: number;
    todayDecisions: number;
  };
  priorityItems: PriorityItem[];
  faculty: {
    total: number;
    presentToday: number;
    lateToday: number;
    absentToday: number;
    needsAttention: number;
  };
  students: { total: number; onCampus: number; offCampus: number };
  pulse: {
    myRate: number;
    collegeAvg: number;
    myRank: number;
    totalDepts: number;
  };
  insights: {
    thisWeek: number;
    lastWeek: number;
    avgResponseSec: number;
  };
  schedule: ScheduleSlot[];
}

interface HodOverviewResponse {
  success?: boolean;
  data?: HodOverviewData;
}


function KpiTile({
  label,
  value,
  tone = "ok",
  linkHref,
  onInspect,
}: {
  label: string;
  value: string | number;
  tone?: "ok" | "warn" | "bad";
  /** (UX-006) Drill-down target: makes the tile a link to the underlying
   *  records so "I see a number, now what?" is answered in one click. */
  linkHref?: string;
  /** Record-backed inspector trigger. Takes precedence over linkHref when
   *  supplied — opens the page's shared EntityInspector instead of
   *  navigating. */
  onInspect?: () => void;
}) {
  const toneClass =
    tone === "bad"
      ? "text-red-400"
      : tone === "warn"
        ? "text-action-warning"
        : "text-text-primary";
  const tile = (
    <div className="surface-card bg-[var(--bg-elev-1)] p-4 min-w-0">
      <div className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${toneClass}`}>{value}</div>
    </div>
  );
  if (onInspect) {
    return (
      <button
        type="button"
        onClick={onInspect}
        aria-label={`${label}: ${value}. Inspect`}
        className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary transition-colors hover:bg-[var(--bg-elev-2)] text-left"
      >
        {tile}
      </button>
    );
  }
  if (linkHref) {
    return (
      <a
        href={linkHref}
        aria-label={`${label}: ${value}. View records`}
        className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary transition-colors hover:bg-[var(--bg-elev-2)]"
      >
        {tile}
      </a>
    );
  }
  return tile;
}

export default function HodTodayPage() {
const user = useAuthStore((s) => s.user);
  const [focusOpen, setFocusOpen] = useState(false);
  // M:1 — HOD may chair multiple departments. The switcher scopes the KPI
  // queries; "All" merges across every chaired department.
  const [activeDept, setActiveDept] = useState<string>("");
  const dashboardUrl = activeDept
    ? `/api/hod/dashboard?department=${encodeURIComponent(activeDept)}`
    : "/api/hod/dashboard";
  const { data, refresh } = useApiResource<HodOverviewResponse>(dashboardUrl, {
    ttlMs: 20_000,
  });
  usePolling(refresh, { intervalMs: 20_000 });

  const sessionDecisions = useHodRetention((s) => s.sessionDecisions);

  const d = data?.data;
  const depts = d?.departments ?? [];
  const showSwitcher = depts.length > 1;
  const counts = d?.counts ?? { pending: 0, escalated: 0, overdue: 0, todayDecisions: 0 };
  const faculty = d?.faculty ?? { total: 0, presentToday: 0, lateToday: 0, absentToday: 0, needsAttention: 0 };
  const insights = d?.insights ?? { thisWeek: 0, lastWeek: 0, avgResponseSec: 0 };
  const pulse = d?.pulse ?? { myRate: 0, collegeAvg: 0, myRank: 0, totalDepts: 0 };
  const students = d?.students ?? { total: 0, onCampus: 0, offCampus: 0 };

  // Single page-level inspector controller: KPI tiles + focus item open the
  // same EntityInspector (one drawer, never stacked). Mirrors the VP
  // inspectQueue pattern.
  const { inspection, inspect, closeInspection } = useEntityInspector();
  const inspectQueue = (kind: "pending" | "escalated") => {
    const pendingCount = counts.pending ?? 0;
    const escalatedCount = counts.escalated ?? 0;
    inspect({
      kind: "escalation",
      title: kind === "pending" ? "Pending approvals" : "Escalated requests",
      subtitle: kind === "pending" ? `${pendingCount} in queue` : `${escalatedCount} escalated`,
      sections: [
        {
          title: "Overview",
          content: (
            <KVPairs
              items={[
                { label: "Pending approvals", value: String(pendingCount) },
                { label: "Escalated", value: String(escalatedCount) },
                { label: "Overdue", value: String(counts.overdue ?? 0) },
              ]}
            />
          ),
        },
        {
          title: "Actions",
          content: (
            <ActionRow>
              <InspectorButton
                href={kind === "pending" ? "/hod/approvals/pending" : "/hod/approvals/escalated"}
                variant="primary"
              >
                Open queue
              </InspectorButton>
            </ActionRow>
          ),
        },
      ],
      detailHref: kind === "pending" ? "/hod/approvals/pending" : "/hod/approvals/escalated",
      detailLabel: "Open queue",
    });
  };
  const pending =
    (counts.pending ?? 0) +
    (counts.escalated ?? 0) +
    (counts.overdue ?? 0);

  const allClassesMarked =
    (d?.schedule ?? []).length > 0 && (d?.schedule ?? []).every((s: ScheduleSlot) => s.marked);
  const zeroFacultyEscalations = (faculty.needsAttention ?? 0) === 0;
  const zeroPendingApprovals = pending === 0;

  useHodStreak({
    allClassesMarked,
    zeroFacultyEscalations,
    zeroPendingApprovals,
  });

  const focusItem: FocusItem | null = useMemo(() => {
    if (!d?.priorityItems || d.priorityItems.length === 0) return null;
    const first = d.priorityItems[0];
    return {
      id: first.id,
      ticket: first.ticket,
      subject: first.subject,
      slaDeadline: first.slaDeadline,
      age: first.age,
      href: first.href,
    };
  }, [d?.priorityItems]);

  const upcoming: UpcomingItem[] =
    d?.priorityItems
      .filter((i: PriorityItem) => Boolean(i.slaDeadline))
      .slice(0, 5)
      .map((i: PriorityItem) => ({
        ticket: i.ticket,
        subject: i.subject,
        slaDeadline: i.slaDeadline!,
        workflowType: "",
      })) ?? [];

  return (
    <>
      <CelebrateOverlay queueEmpty={pending === 0 && sessionDecisions > 0} />
      <FocusMode open={focusOpen} onClose={() => setFocusOpen(false)} />

      <div className="mx-auto w-full max-w-7xl space-y-4 min-w-0">
<CustomRoleGreeting name={user?.name} role="hod" />
        <RoleOnboarding />
<PageHeader title="Head of Department" subtitle="Department leadership console" />
{showSwitcher && (
  <div className="flex flex-wrap items-center gap-1.5 text-xs">
    <span className="text-text-muted font-medium mr-1">Chairing:</span>
    <button
      onClick={() => setActiveDept("")}
      className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
        activeDept === ""
          ? "border-action-primary bg-action-primary/10 text-action-primary"
          : "border-border text-text-muted hover:text-text-primary"
      }`}
    >
      All ({depts.length})
    </button>
    {depts.map((dep) => (
      <button
        key={dep.code}
        onClick={() => setActiveDept(dep.code)}
        className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
          activeDept === dep.code
            ? "border-action-primary bg-action-primary/10 text-action-primary"
            : "border-border text-text-muted hover:text-text-primary"
        }`}
      >
        {dep.name}
      </button>
    ))}
  </div>
)}
<ContextSituationBar
          roleLabel="Head of Department"
          purpose="Oversee department academic operations, faculty attendance, and escalation queues."
          why="HOD oversight ensures departmental curriculum delivery, faculty staffing, and urgent permission escalations stay on track."
          contextLabel="Leadership Console"
          statusTone={pending > 0 ? "warn" : "ok"}
          statusPill={pending > 0 ? `${pending} pending` : "All clear"}
          statusSummary={
            pending > 0
              ? `${pending} pending approval${pending === 1 ? "" : "s"} require department leadership review.`
              : "No pending approval requests requiring department action today."
          }
          primaryAction={{ label: "Approvals Queue", href: "/hod", badgeCount: pending }}
          secondaryActions={[
            { label: "Faculty Directory", href: "/hod/faculty/directory" },
            { label: "Department Reports", href: "/hod/reports" },
          ]}
        />
      {/* HOD preference: absence-with-leave alerts (self-opt-in, off by default) */}
      <PreferencesCard />

      <LivePulseStrip items={[{ id: "queue", label: "HOD Queue", valueLabel: "Live", tone: "warn", benchmark: "Review pending department requests" }, { id: "sla", label: "SLA Target", valueLabel: "< 2h", tone: "info", benchmark: "Forward approved passes to VP" }]} />

      {/* Gate Monitor Console — HOD sees department-scoped presence + anomalies */}
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="text-sm font-semibold mb-2">Department Presence & Anomalies</h2>
        <p className="text-xs text-text-muted mb-4">Live location × role matrix scoped to your department. Click any element to drill into student attendance or anomaly queue.</p>
        <GateMonitorConsole role="hod" />
      </section>
        <WidgetBoundary name="HodKpis" title="HOD KPIs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiTile label="Pending approvals" value={counts.pending ?? 0} onInspect={() => inspectQueue("pending")} />
            <KpiTile label="Escalated" value={counts.escalated ?? 0} tone={(counts.escalated ?? 0) > 0 ? "warn" : "ok"} onInspect={() => inspectQueue("escalated")} />
            <KpiTile label="Faculty present" value={faculty.total ? `${faculty.presentToday}/${faculty.total}` : "—"} linkHref="/hod/faculty/directory" />
            <KpiTile label="Dept rank" value={pulse.myRank ? `#${pulse.myRank}/${pulse.totalDepts}` : "—"} linkHref="/hod/reports" />
          </div>
        </WidgetBoundary>

        {/* On-watch students — auto-rotating at-risk spotlight, deep-link to record. */}
        <WidgetBoundary name="StudentSpotlight" title="On Watch">
          <StudentSpotlightStrip detailHrefPrefix="/hod/students/" />
        </WidgetBoundary>

        {/* Campus people presence — at-risk flags + clickable branch/hostel
            filtered who-is-in/who-is-out infographics (shared design). */}
        <WidgetBoundary name="PeoplePresence" title="Campus People & Attendance">
          <PeoplePresencePanel />
        </WidgetBoundary>
                {/* 1. Morning brief — greeting + dual streaks + progress */}
        <WidgetBoundary name="MorningBrief" title="Morning Brief">
          <MorningBrief
            pending={pending}
            cleared={counts.todayDecisions ?? 0}
            target={Math.max(5, pending + (counts.todayDecisions ?? 0))}
            streak={<StreakBadge />}
          />
        </WidgetBoundary>

        {/* 2. Between classes — teaching rhythm */}
        <WidgetBoundary name="BetweenClasses" title="Between Classes">
          <BetweenClasses
            schedule={d?.schedule ?? []}
            pendingCount={pending}
          />
        </WidgetBoundary>

        {/* Live classes — department academic surface */}
        <LiveClassCard title="Department Live" scope="department" />

        {/* 3. Focus zone — the one thing to clear right now */}
        <WidgetBoundary name="FocusZone" title="Focus Zone">
          <FocusZone item={focusItem} onEnterFocus={() => setFocusOpen(true)} />
        </WidgetBoundary>

        {/* 4. Department pulse + Faculty care — the care view */}
        <WidgetBoundary name="PulseAndCare" title="Department Pulse & Faculty Care">
          <div className="grid gap-4 md:grid-cols-2">
            <DepartmentPulse
              myRate={pulse.myRate ?? 0}
              collegeAvg={pulse.collegeAvg ?? 0}
              myRank={pulse.myRank ?? 0}
              totalDepts={pulse.totalDepts ?? 0}
            />
            <FacultyCare
              total={faculty.total ?? 0}
              presentToday={faculty.presentToday ?? 0}
              lateToday={faculty.lateToday ?? 0}
              absentToday={faculty.absentToday ?? 0}
            />
          </div>
        </WidgetBoundary>

        {/* 4b. Department workforce — every staff/faculty member under this HOD,
            categorized, with today's in/out record. */}
        <WidgetBoundary name="DepartmentWorkforce" title="Department Workforce">
          <DepartmentWorkforceCard compact />
        </WidgetBoundary>

        {/* 5. Student impact */}
        <WidgetBoundary name="ImpactCard" title="Student Impact">
          <ImpactCard
            studentsTotal={students.total ?? 0}
            onCampus={students.onCampus ?? 0}
            decisionsToday={counts.todayDecisions ?? 0}
          />
        </WidgetBoundary>

        {/* 5b. Dept class reviews (the new class-review pipeline roll-up) */}
        <DeptClassReviewsCard />

        {/* 6. Scorecard */}
        <WidgetBoundary name="Scorecard" title="Scorecard">
          <Scorecard
            thisWeek={insights.thisWeek ?? 0}
            lastWeek={insights.lastWeek ?? 0}
            avgResponseSec={insights.avgResponseSec ?? 0}
          />
        </WidgetBoundary>

        {/* 7. Wins + Insight */}
        <WidgetBoundary name="WinsAndInsights" title="Wins & Insights">
          <div className="grid gap-4 md:grid-cols-2">
            <WinFeed />
            <InsightCard
              facultyNeedsAttention={faculty.needsAttention ?? 0}
              pendingApprovals={pending}
              departmentRank={pulse.myRank ?? 0}
              totalDepts={pulse.totalDepts ?? 0}
            />
          </div>
        </WidgetBoundary>

        {/* 8. Upcoming */}
        <WidgetBoundary name="UpcomingPreview" title="Upcoming Preview">
          <UpcomingPreview items={upcoming} />
        </WidgetBoundary>

        {/* 9. Retention & Analytics Widgets */}

        <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
      </div>
    </>
  );
}
