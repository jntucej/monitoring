"use client";

/**
 * FacultyDashboardShell — the catalog-driven, zero-hardcoded faculty hub.
 *
 * Rendered at /faculty:
 *   1. Identity + regulation chip
 *   2. Class/subject focus switcher
 *   3. Command strip (Today · SLA Queue · Knowledge Gaps · At-Risk Mentees)
 *   4. Stacked workbench sections: Today's periods, My Focus, SLA queue,
 *      Knowledge gap cards, At-risk mentees, Private vault, Weekly schedule
 *
 * No institutional rule is hardcoded — thresholds come from the catalog +
 * resolveAttendanceVerdict (identical to the student dashboard). Section
 * navigation is anchor-based, not tab-state based.
 */
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  CalendarClock,
  CalendarDays,
  BrainCircuit,
  AlertTriangle,
  Clock,
  Users,
  User,
  DoorOpen,
  Lock,
  Sparkles,
  ChevronRight,
  RefreshCw,
  ListChecks,
  MapPin,
  Ticket,
  FileText,
} from "lucide-react";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useApiResource } from "@/hooks/useApiResource";
import { useCatalog } from "@/hooks/useCatalog";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { FacultyFocusProvider } from "./FacultyFocusContext";
import { ClassFocusSwitcher } from "./ClassFocusSwitcher";
import { NextTopicCard } from "./NextTopicCard";
import { StudentInterestsCard } from "./StudentInterestsCard";
import { StudyMaterialsCard } from "./StudyMaterialsCard";
import { ClassConfirmCard } from "./ClassConfirmCard";
import { AssignmentsCard } from "./AssignmentsCard";
import { ClassReviewsWidget } from "./ClassReviewsWidget";
import {
  FACULTY_PAGE_CLASS,
  FACULTY_TABLE_WRAPPER,
  FACULTY_TH_CLASS,
  FACULTY_TD_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  facultyButtonClass,
} from "./shared/FacultyUI";

const SECTION_LINKS = [
  { id: "today", label: "Today", icon: CalendarClock },
  { id: "teaching", label: "Teaching", icon: ListChecks },
  { id: "focus", label: "My Focus", icon: Sparkles },
  { id: "upcoming", label: "Upcoming", icon: CalendarDays },
  { id: "sla", label: "SLA Queue", icon: Clock },
  { id: "gaps", label: "Knowledge Gaps", icon: BrainCircuit },
  { id: "mentees", label: "Mentees", icon: Users },
  { id: "vault", label: "Private Vault", icon: Lock },
  { id: "schedule", label: "Schedule", icon: DoorOpen },
] as const;

interface UpcomingClassRow {
  sessionId: string;
  classId: string;
  className: string;
  section: string | null;
  year: number | null;
  subjectCode: string | null;
  subjectName: string | null;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  sessionDate: string;
  confirmationState: string;
  status: string;
}

interface UpcomingClassesResp {
  success: boolean;
  data: {
    date: string;
    days: number;
    total: number;
    confirmed: UpcomingClassRow[];
    excluded: UpcomingClassRow[];
  };
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function FacultyDashboardShell() {
  const { state, loading, error, refresh } = useFacultyState();
  const { catalog } = useCatalog();
  const { focusOptions, subjectCodes } = useMyClassesFocus();
  const { data: upcomingData, loading: upcomingLoading } =
    useApiResource<UpcomingClassesResp>(
      "/api/faculty/attendance/upcoming?days=2",
      { ttlMs: 60_000 },
    );
  const upcomingConfirmed = upcomingData?.data?.confirmed ?? [];

  if (loading && !state) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyCard>
          <FacultyInlineLoading label="Loading your faculty state…" />
        </FacultyCard>
      </div>
    );
  }

  if (!state || error) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyAlert
          tone="danger"
          action={
            <button
              type="button"
              onClick={() => void refresh()}
              className={facultyButtonClass("secondary", "sm")}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Retry
            </button>
          }
        >
          No faculty state available{error ? ` (${error})` : ""}.
        </FacultyAlert>
      </div>
    );
  }

  const {
    identity,
    scope,
    commandStrip,
    today,
    slaQueue,
    knowledgeGaps,
    mentees,
    privateVault,
    schedule,
    upcomingEvents,
  } = state;

  const scheduleDays = schedule.filter((d) => d.periods.length > 0);
  const scopeLabel = scope.hasScope
    ? scope.classes
        .map((c) => c.name || `${c.year} ${c.section}`)
        .join(", ")
    : "";

  const commandCards = [
    {
      id: "today",
      label: "Today",
      value: commandStrip.todayPeriods,
      helper: "periods scheduled · view",
      icon: CalendarClock,
      tone: "text-text-primary",
    },
    {
      id: "sla",
      label: "SLA Queue",
      value: commandStrip.slaOpen,
      helper: "open escalations · view",
      icon: Clock,
      tone: commandStrip.slaOpen > 0 ? "text-action-warning" : "text-text-primary",
    },
    {
      id: "gaps",
      label: "Knowledge Gaps",
      value: commandStrip.knowledgeGapCards,
      helper: "clustered cards · view",
      icon: BrainCircuit,
      tone: "text-text-primary",
    },
    {
      id: "mentees",
      label: "At-Risk Mentees",
      value: commandStrip.atRiskMentees,
      helper: "hall ticket locked · view",
      icon: AlertTriangle,
      tone:
        commandStrip.atRiskMentees > 0 ? "text-action-danger" : "text-action-success",
    },
  ];

  return (
    <FacultyFocusProvider focusOptions={focusOptions} subjectCodes={subjectCodes}>
      <div className={FACULTY_PAGE_CLASS}>
        {/* ── Identity ─────────────────────────────────────────────── */}
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              {identity.name ?? "Faculty"}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="entry" dot={false}>
                {identity.role}
                {scopeLabel ? ` · ${scopeLabel}` : ""}
              </Badge>
            </div>
          </div>
          <Link
            href="/faculty/profile"
            className={facultyButtonClass("secondary", "md", "shrink-0 self-start")}
          >
            <User className="size-4" aria-hidden="true" />
            My profile
          </Link>
        </header>

        {/* ── Class/Subject focus switcher ─────────────────────────── */}
        <ClassFocusSwitcher />

        {/* ── Command strip ────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {commandCards.map((card) => {
            const Icon = card.icon;
            return (
              <a
                key={card.id}
                href={`#${card.id}`}
                className="surface-card flex min-w-0 flex-col bg-bg-surface p-4 transition-colors hover:border-action-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <div className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-text-secondary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    {card.label}
                  </p>
                </div>
                <p className={`mt-3 text-2xl font-bold tabular-nums ${card.tone}`}>
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-text-muted">{card.helper}</p>
              </a>
            );
          })}
        </div>

        {/* ── Section jump nav ─────────────────────────────────────── */}
        <nav aria-label="Workbench sections" className="flex flex-wrap gap-1.5">
          {SECTION_LINKS.map((section) => {
            const Icon = section.icon;
            return (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {section.label}
              </a>
            );
          })}
        </nav>

        {/* ── AI Assistant Shortcuts ────────────────────────────────── */}
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            onClick={() =>
              (window as any).__cejosOpenAgent?.({
                sourcePage: "/faculty",
                operationType: "attendance_daily",
                initialMessage: "Prepare today's attendance for all my classes.",
              })
            }
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-action-primary/30 bg-action-primary/5 px-3 py-1.5 text-xs font-semibold text-action-primary transition-colors hover:bg-action-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            Prepare Today's Attendance
          </button>
          <button
            type="button"
            onClick={() =>
              (window as any).__cejosOpenAgent?.({
                sourcePage: "/faculty",
                operationType: "marks_submit",
                initialMessage: "Prepare internal marks for my classes.",
              })
            }
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-action-primary/30 bg-action-primary/5 px-3 py-1.5 text-xs font-semibold text-action-primary transition-colors hover:bg-action-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          >
            <FileText className="size-3.5" aria-hidden="true" />
            Prepare Marks
          </button>
          <button
            type="button"
            onClick={() =>
              (window as any).__cejosOpenAgent?.({
                sourcePage: "/faculty",
                operationType: "attendance_dispute",
                initialMessage: "Show my pending attendance disputes.",
              })
            }
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-action-primary/30 bg-action-primary/5 px-3 py-1.5 text-xs font-semibold text-action-primary transition-colors hover:bg-action-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          >
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            Review Disputes
          </button>
          <button
            type="button"
            onClick={() =>
              (window as any).__cejosOpenAgent?.({
                sourcePage: "/faculty",
                operationType: "mentee_summary",
                initialMessage: "Prepare my mentee progress summary.",
              })
            }
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-action-primary/30 bg-action-primary/5 px-3 py-1.5 text-xs font-semibold text-action-primary transition-colors hover:bg-action-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          >
            <Users className="size-3.5" aria-hidden="true" />
            Mentee Summary
          </button>
        </div>

        {/* ── Today ────────────────────────────────────────────────── */}
        <div id="today" className="scroll-mt-20">
          <FacultyCard title="Today's periods" icon={CalendarClock}>
            {today.length === 0 ? (
              <p className="text-sm text-text-secondary">No periods scheduled today.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {today.map((p, i) => (
                  <li key={i}>
                    <Link
                      href={`/faculty/periods/${p.periodNo}?classId=${encodeURIComponent(p.classId)}`}
                      className="flex flex-col gap-2 rounded-xl border border-border p-3 text-sm transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0 break-words text-text-primary">
                        {p.start}–{p.end} · {p.className}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge variant="entry" dot={false}>
                          Period {p.periodNo}
                          {p.hall ? ` · ${p.hall}` : ""}
                        </Badge>
                        <ChevronRight className="size-4 text-text-muted" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </FacultyCard>
        </div>

        {/* ── Teaching actions ─────────────────────────────────────── */}
        <div id="teaching" className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Teaching</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Confirm today&rsquo;s classes, track assignment submissions, and review student
              feedback — all in one place.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <ClassConfirmCard />
            <AssignmentsCard />
            <div className="lg:col-span-2">
              <ClassReviewsWidget />
            </div>
          </div>
        </div>

        {/* ── My Focus ─────────────────────────────────────────────── */}
        <div id="focus" className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-text-primary">My Focus</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Focused view of what you&rsquo;ll teach next, what your students care about, and
              the materials you&rsquo;re managing — for the class and subject selected above.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <NextTopicCard />
            <StudentInterestsCard />
            <StudyMaterialsCard />
          </div>
        </div>

        {/* ── Upcoming ─────────────────────────────────────────────── */}
        <div id="upcoming" className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Upcoming</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Confirmed classes for the next two days and published campus events.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <FacultyCard
              title="Upcoming classes"
              description="Confirmed sessions · next 2 days"
              icon={CalendarDays}
            >
              {upcomingLoading && upcomingConfirmed.length === 0 ? (
                <FacultyInlineLoading label="Loading upcoming classes…" />
              ) : upcomingConfirmed.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  No confirmed upcoming classes. Confirm today&rsquo;s sessions above to
                  see them here.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {upcomingConfirmed.slice(0, 8).map((c) => (
                    <li key={c.sessionId}>
                      <Link
                        href={`/faculty/periods/${c.periodNo}?classId=${encodeURIComponent(c.classId)}`}
                        className="flex flex-col gap-1.5 rounded-xl border border-border p-3 text-sm transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="min-w-0">
                          <span className="block break-words font-medium text-text-primary">
                            {c.className}
                            {c.subjectName || c.subjectCode
                              ? ` · ${c.subjectName ?? c.subjectCode}`
                              : ""}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                            <CalendarDays className="size-3" aria-hidden="true" />
                            {new Date(`${c.sessionDate}T00:00:00`).toLocaleDateString(
                              "en-IN",
                              { weekday: "short", day: "numeric", month: "short" },
                            )}
                            <span className="tabular-nums">
                              {c.startTime}–{c.endTime}
                            </span>
                            {c.room && (
                              <>
                                <MapPin className="size-3" aria-hidden="true" />
                                {c.room}
                              </>
                            )}
                          </span>
                        </span>
                        <Badge variant="entry" dot={false} className="shrink-0">
                          P{c.periodNo}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </FacultyCard>

            <FacultyCard
              title="Upcoming events"
              description="Published campus events"
              icon={Ticket}
            >
              {upcomingEvents.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  No upcoming campus events right now.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {upcomingEvents.slice(0, 8).map((e) => (
                    <li
                      key={e.id}
                      className="rounded-xl border border-border p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block break-words font-medium text-text-primary">
                            {e.title}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                            <CalendarDays className="size-3" aria-hidden="true" />
                            {formatDateTime(e.startsAt)}
                            {e.location && (
                              <>
                                <MapPin className="size-3" aria-hidden="true" />
                                {e.location}
                              </>
                            )}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {e.category && (
                            <Badge variant="entry" dot={false}>
                              {e.category}
                            </Badge>
                          )}
                          {e.isRegistered && (
                            <Badge variant="success" dot={false}>
                              Registered
                            </Badge>
                          )}
                        </span>
                      </div>
                      {e.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-text-secondary">
                          {e.description}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                        <span className="tabular-nums">
                          {e.registrations}
                          {e.capacity != null ? ` / ${e.capacity}` : ""} registered
                        </span>
                        <Link
                          href={`/campus/events/${encodeURIComponent(e.id)}`}
                          className="inline-flex min-h-8 items-center gap-0.5 font-semibold text-action-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        >
                          View event
                          <ChevronRight className="size-3" aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </FacultyCard>
          </div>
        </div>

        {/* ── SLA Queue ────────────────────────────────────────────── */}
        <div id="sla" className="scroll-mt-20">
          <FacultyCard title="Open escalations (SLA)" icon={Clock} flush>
            {slaQueue.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary sm:p-5">No open escalations.</p>
            ) : (
              <div className={FACULTY_TABLE_WRAPPER}>
                <table className="w-full min-w-[560px] text-left">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={FACULTY_TH_CLASS}>Topic</th>
                      <th className={FACULTY_TH_CLASS}>Routed to</th>
                      <th className={FACULTY_TH_CLASS}>Status</th>
                      <th className={FACULTY_TH_CLASS}>SLA Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {slaQueue.map((s) => (
                      <tr key={s.id}>
                        <td className={FACULTY_TD_CLASS}>{s.topic}</td>
                        <td className={FACULTY_TD_CLASS}>{s.targetRole}</td>
                        <td className={FACULTY_TD_CLASS}>
                          <Badge variant="leave" dot={false}>
                            {s.status}
                          </Badge>
                        </td>
                        <td className={`${FACULTY_TD_CLASS} whitespace-nowrap`}>
                          {formatDateTime(s.dueAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </FacultyCard>
        </div>

        {/* ── Knowledge Gaps ───────────────────────────────────────── */}
        <div id="gaps" className="scroll-mt-20">
          <FacultyCard
            title="Knowledge Gap Cards"
            description={
              catalog?.routingPolicies?.length
                ? "Threshold from routing policies"
                : undefined
            }
            icon={BrainCircuit}
            flush
          >
            {knowledgeGaps.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary sm:p-5">
                No clustered abstentions yet. When 3+ students ask the same unanswered
                question, it appears here.
              </p>
            ) : (
              <div className={FACULTY_TABLE_WRAPPER}>
                <table className="w-full min-w-[560px] text-left">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={FACULTY_TH_CLASS}>Clustered Question</th>
                      <th className={FACULTY_TH_CLASS}>Abstentions</th>
                      <th className={FACULTY_TH_CLASS}>Cohort</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {knowledgeGaps.map((g) => (
                      <tr key={g.clusterId}>
                        <td className={FACULTY_TD_CLASS}>{g.question}</td>
                        <td className={FACULTY_TD_CLASS}>
                          <Badge variant="entry" dot={false}>
                            {g.abstentionCount}+
                          </Badge>
                        </td>
                        <td className={FACULTY_TD_CLASS}>{g.groupSlug}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </FacultyCard>
        </div>

        {/* ── Mentees ──────────────────────────────────────────────── */}
        <div id="mentees" className="scroll-mt-20">
          <FacultyCard
            title={`Mentees (${mentees.length} in your sections)`}
            icon={Users}
            flush
          >
            {mentees.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary sm:p-5">
                No mentees assigned.
              </p>
            ) : (
              <div className={FACULTY_TABLE_WRAPPER}>
                <table className="w-full min-w-[620px] text-left">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={FACULTY_TH_CLASS}>Roll</th>
                      <th className={FACULTY_TH_CLASS}>Student</th>
                      <th className={FACULTY_TH_CLASS}>Section</th>
                      <th className={FACULTY_TH_CLASS}>Hall Ticket</th>
                      <th className={FACULTY_TH_CLASS}>Att %</th>
                      <th className={FACULTY_TH_CLASS}>
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {mentees.slice(0, 50).map((m) => (
                      <tr key={m.studentId}>
                        <td className={`${FACULTY_TD_CLASS} whitespace-nowrap font-mono text-xs`}>
                          {m.roll ?? "—"}
                        </td>
                        <td className={FACULTY_TD_CLASS}>{m.name}</td>
                        <td className={FACULTY_TD_CLASS}>{m.sectionLabel ?? "—"}</td>
                        <td className={FACULTY_TD_CLASS}>
                          {m.hallTicketStatus ? (
                            <Badge variant={m.atRisk ? "error" : "success"} dot={false}>
                              {m.hallTicketStatus}
                            </Badge>
                          ) : (
                            <span className="text-xs text-text-muted">No data</span>
                          )}
                        </td>
                        <td className={`${FACULTY_TD_CLASS} tabular-nums`}>
                          {m.aggregatePct != null ? `${m.aggregatePct}%` : "—"}
                        </td>
                        <td className={`${FACULTY_TD_CLASS} text-right`}>
                          <Link
                            href={`/faculty/mentees/${m.studentId}`}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-action-primary hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                          >
                            View
                            <ChevronRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </FacultyCard>
        </div>

        {/* ── Private Vault ────────────────────────────────────────── */}
        <div id="vault" className="scroll-mt-20">
          <FacultyCard
            title="Private Vault — sensitive disputes"
            icon={Lock}
            flush
          >
            {privateVault.length === 0 ? (
              <p className="p-4 text-sm text-text-secondary sm:p-5">
                No private disputes pending.
              </p>
            ) : (
              <div className={FACULTY_TABLE_WRAPPER}>
                <table className="w-full min-w-[620px] text-left">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={FACULTY_TH_CLASS}>Topic</th>
                      <th className={FACULTY_TH_CLASS}>Escalated to</th>
                      <th className={FACULTY_TH_CLASS}>Status</th>
                      <th className={FACULTY_TH_CLASS}>SLA Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {privateVault.map((v) => (
                      <tr key={v.id}>
                        <td className={FACULTY_TD_CLASS}>{v.topic}</td>
                        <td className={FACULTY_TD_CLASS}>{v.targetRole}</td>
                        <td className={FACULTY_TD_CLASS}>{v.status}</td>
                        <td className={`${FACULTY_TD_CLASS} whitespace-nowrap`}>
                          {formatDateTime(v.dueAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </FacultyCard>
        </div>

        {/* ── Schedule ─────────────────────────────────────────────── */}
        <div id="schedule" className="scroll-mt-20">
          <FacultyCard title="Weekly schedule" icon={DoorOpen}>
            {scheduleDays.length === 0 ? (
              <p className="text-sm text-text-secondary">
                No scheduled periods this week.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {scheduleDays.map((d) => (
                  <div key={d.day} className="min-w-0 rounded-xl border border-border p-3">
                    <h4 className="mb-2 text-sm font-semibold text-text-primary">
                      {d.day >= 1 && d.day <= 7
                        ? new Date(2024, 0, d.day).toLocaleDateString("en", {
                            weekday: "short",
                          })
                        : `Day ${d.day}`}
                    </h4>
                    <ul className="flex flex-col gap-1.5">
                      {d.periods.map((p, i) => (
                        <li key={i} className="text-xs text-text-secondary">
                          <span className="tabular-nums">
                            {p.start}–{p.end}
                          </span>
                          <Badge variant="entry" dot={false} className="ml-1">
                            P{p.periodNo}
                          </Badge>
                          <span className="ml-1 break-words">{p.className}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </FacultyCard>
        </div>
      </div>
    </FacultyFocusProvider>
  );
}
