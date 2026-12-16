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
  BrainCircuit,
  AlertTriangle,
  Clock,
  Users,
  User,
  DoorOpen,
  Lock,
  Sparkles,
  ChevronRight,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useCatalog } from "@/hooks/useCatalog";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { FacultyFocusProvider } from "./FacultyFocusContext";
import { ClassFocusSwitcher } from "./ClassFocusSwitcher";
import { NextTopicCard } from "./NextTopicCard";
import { StudentInterestsCard } from "./StudentInterestsCard";
import { StudyMaterialsCard } from "./StudyMaterialsCard";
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
  { id: "focus", label: "My Focus", icon: Sparkles },
  { id: "sla", label: "SLA Queue", icon: Clock },
  { id: "gaps", label: "Knowledge Gaps", icon: BrainCircuit },
  { id: "mentees", label: "Mentees", icon: Users },
  { id: "vault", label: "Private Vault", icon: Lock },
  { id: "schedule", label: "Schedule", icon: DoorOpen },
] as const;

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
