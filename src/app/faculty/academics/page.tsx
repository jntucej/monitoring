"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

// /faculty/academics — one combined "Academics" workspace.
//
// Folds the four formerly separate faculty pages into a single tabbed surface
// so the main nav stays lean (one item, not four) while every workflow is
// still reachable:
//   - Mentees      — the cohort + advising drawer (formerly /faculty/mentees)
//   - Bridge       — knowledge gaps / private vault / escalations (formerly /faculty/bridge)
//   - Evaluations  — CIE & lab marks grid (formerly /faculty/evaluations)
//   - Internal     — exam date proposals (formerly /faculty/internal-exams)
//
// Tabs are URL-backed (?tab=...) so a deep link or refresh lands on the right
// panel. Each panel is its real page component, so no feature is lost.

import React, { Suspense } from "react";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Tabs } from "@/components/ui/tabs";
import { useUrlState } from "@/hooks/useUrlState";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { CalendarClock, ListChecks, Loader2, ShieldCheck, Users } from "lucide-react";

type TabKey = "classes" | "mentees" | "bridge" | "evaluations" | "internal";

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: "classes", label: "Classes & Subjects", icon: <ListChecks className="h-3.5 w-3.5" /> },
  { key: "mentees", label: "Mentees", icon: <Users className="h-3.5 w-3.5" /> },
  { key: "bridge", label: "Bridge", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  { key: "evaluations", label: "Evaluations", icon: <ListChecks className="h-3.5 w-3.5" /> },
  { key: "internal", label: "Internal Exams", icon: <CalendarClock className="h-3.5 w-3.5" /> },
];

// Lazy so each domain's data fetch only fires when its tab is visited.
const ClassesTab = React.lazy(() => import("@/components/faculty/AssignedClassesCard"));
const MenteesTab = React.lazy(() => import("@/components/faculty/MenteesPanel"));
const BridgeTab = React.lazy(() => import("@/components/faculty/BridgePanel"));
const EvaluationsTab = React.lazy(() => import("@/components/faculty/EvaluationsPanel"));
const InternalTab = React.lazy(() => import("@/components/faculty/InternalExamsPanel"));

export default function FacultyAcademicsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading academics…
        </div>
      }
    >
      <AcademicsInner />
    </Suspense>
  );
}

function AcademicsInner() {
  const [tab, setTab] = useUrlState("tab", "classes");
  const { loading, error } = useFacultyGatekeeper(true);
  const active = TABS.find((t) => t.key === (tab as TabKey)) ?? TABS[0];

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Academics" },
        ]}
      />

      <header>
        <h1 className="text-xl font-semibold text-text-primary">Academics</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Mentees, authority bridge, evaluations and internal exam proposals in one place.
        </p>
      </header>

      {error && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          Some data is unavailable ({error}). Panels show what they can load.
        </p>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v)}>
        <Tabs.List>
          {TABS.map((t) => (
            <Tabs.Tab key={t.key} value={t.key}>
              <span className="inline-flex items-center gap-1.5">
                {t.icon}
                {t.label}
              </span>
            </Tabs.Tab>
          ))}
        </Tabs.List>

        <Tabs.Panel value={active.key}>
          {loading && !error ? (
            <p className="flex items-center gap-2 py-12 text-sm text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading academics…
            </p>
          ) : (
            <Suspense
              fallback={
                <p className="flex items-center gap-2 py-12 text-sm text-text-secondary">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading panel…
                </p>
              }
            >
              {active.key === "classes" && <ClassesTab />}
              {active.key === "mentees" && <MenteesTab />}
              {active.key === "bridge" && <BridgeTab />}
              {active.key === "evaluations" && <EvaluationsTab />}
              {active.key === "internal" && <InternalTab />}
            </Suspense>
          )}
        </Tabs.Panel>
      </Tabs>      <DrillDownNav links={ [
  { href: "/faculty/academics", label: "Academics" },
  { href: "/faculty/attendance", label: "Attendance" },
  { href: "/faculty/marks", label: "Marks" },
  { href: "/faculty/assignments", label: "Assignments" },
  { href: "/faculty/materials", label: "Materials" },
] } />

    </div>
  );
}