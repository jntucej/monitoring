"use client";

// /faculty/academics — one combined "Academics" workspace.
//
// Folds the former separate faculty surfaces into a single scannable page
// with anchor-based section navigation (not tab state):
//   - Classes & subjects — assigned sections + subject deep dive
//   - Mentees            — the cohort + advising drawer
//   - Bridge             — knowledge gaps / private vault / escalations
//   - Evaluations        — CIE & lab marks grid
//   - Internal exams     — exam date proposals
//
// Deep links use hash anchors (#classes, #mentees, #bridge, #evaluations,
// #internal). Legacy ?tab=... query links are still honoured by scrolling to
// the matching section after mount. Each panel is its real component, so no
// feature is lost.

import React, { Suspense, useEffect } from "react";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import {
  FacultyAlert,
  FacultyInlineLoading,
  FacultyPageHeader,
  FACULTY_PAGE_CLASS,
} from "@/components/faculty/shared/FacultyUI";
import {
  BookOpen,
  CalendarClock,
  ListChecks,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type SectionKey = "classes" | "mentees" | "bridge" | "evaluations" | "internal";

const SECTIONS: { key: SectionKey; label: string; icon: LucideIcon }[] = [
  { key: "classes", label: "Classes & Subjects", icon: BookOpen },
  { key: "mentees", label: "Mentees", icon: Users },
  { key: "bridge", label: "Bridge", icon: ShieldCheck },
  { key: "evaluations", label: "Evaluations", icon: ListChecks },
  { key: "internal", label: "Internal Exams", icon: CalendarClock },
];

const LEGACY_KEYS: SectionKey[] = ["classes", "mentees", "bridge", "evaluations", "internal"];

const ClassesPanel = React.lazy(() => import("@/components/faculty/AssignedClassesCard"));
const MenteesPanel = React.lazy(() => import("@/components/faculty/MenteesPanel"));
const BridgePanel = React.lazy(() => import("@/components/faculty/BridgePanel"));
const EvaluationsPanel = React.lazy(() => import("@/components/faculty/EvaluationsPanel"));
const InternalPanel = React.lazy(() => import("@/components/faculty/InternalExamsPanel"));

function PanelFallback({ label }: { label: string }) {
  return <FacultyInlineLoading label={`Loading ${label}…`} />;
}

export default function FacultyAcademicsPage() {
  return (
    <Suspense fallback={<FacultyInlineLoading label="Loading academics…" />}>
      <AcademicsInner />
    </Suspense>
  );
}

function AcademicsInner() {
  const { loading, error } = useFacultyGatekeeper(true);

  // Honour legacy ?tab=… deep links without using tab state.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const legacy = params.get("tab");
    if (!legacy) return;
    if (!LEGACY_KEYS.includes(legacy as SectionKey)) return;
    const target = document.getElementById(legacy);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Academics" },
        ]}
      />

      <FacultyPageHeader
        title="Academics"
        subtitle="Classes, mentees, authority bridge, evaluations and internal exam proposals in one place."
        icon={BookOpen}
      />

      {error && (
        <FacultyAlert tone="warning">
          Some data is unavailable ({error}). Sections show what they can load.
        </FacultyAlert>
      )}

      <nav
        aria-label="Academics sections"
        className="sticky top-16 z-20 -mx-4 border-b border-border bg-bg-canvas/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:top-0 lg:-mx-8 lg:px-8"
      >
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <a
                key={section.key}
                href={`#${section.key}`}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm font-semibold text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <Icon className="size-4" aria-hidden="true" />
                {section.label}
              </a>
            );
          })}
        </div>
      </nav>

      {loading && !error ? (
        <FacultyInlineLoading label="Loading academics…" />
      ) : (
        <div className="space-y-5">
          <section id="classes" className="scroll-mt-32 md:scroll-mt-20">
            <Suspense fallback={<PanelFallback label="classes" />}>
              <ClassesPanel />
            </Suspense>
          </section>

          <section id="mentees" className="scroll-mt-32 md:scroll-mt-20">
            <Suspense fallback={<PanelFallback label="mentees" />}>
              <MenteesPanel />
            </Suspense>
          </section>

          <section id="bridge" className="scroll-mt-32 md:scroll-mt-20">
            <Suspense fallback={<PanelFallback label="bridge" />}>
              <BridgePanel />
            </Suspense>
          </section>

          <section id="evaluations" className="scroll-mt-32 md:scroll-mt-20">
            <Suspense fallback={<PanelFallback label="evaluations" />}>
              <EvaluationsPanel />
            </Suspense>
          </section>

          <section id="internal" className="scroll-mt-32 md:scroll-mt-20">
            <Suspense fallback={<PanelFallback label="internal exams" />}>
              <InternalPanel />
            </Suspense>
          </section>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/faculty/academics", label: "Academics" },
          { href: "/faculty/attendance", label: "Attendance" },
          { href: "/faculty/marks", label: "Marks" },
          { href: "/faculty/assignments", label: "Assignments" },
          { href: "/faculty/materials", label: "Materials" },
        ]}
      />
    </div>
  );
}
