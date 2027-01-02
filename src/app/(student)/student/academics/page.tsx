"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, lazy } from "react";
import React from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Clock,
  FileCheck,
  GraduationCap,
  List,
  ListChecks,
  Play,
  Terminal,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

const AcademicCommandCentre = lazy(
  () => import("@/components/student/AcademicCommandCentre"),
);

interface WorkspaceLink {
  label: string;
  href: string;
  desc: string;
  icon: React.ElementType;
}

/**
 * /student/academics — Academic Command Centre + interactive workspace.
 *
 * The hub is no longer a shell that only links to 4 sub-views. Every major
 * academic record (attendance, marks, exams, assignments, materials,
 * timetable, calendar, session records, dispute filing) is reachable from a
 * real clickable card on this page, so students navigate *through* the
 * workspace instead of hunting through a flat 20-item nav rail.
 *
 * All targets are existing pages — no new routes, no dead buttons.
 */
export default function AcademicsStudentPage() {
  const groups = [
    {
      heading: "Attendance",
      links: [
        {
          label: "Attendance Summary",
          href: "/student/attendance",
          desc: "Overall rate, safe skips, daily log.",
          icon: Calendar,
        },
        {
          label: "Today's Classes",
          href: "/student/today-class",
          desc: "What's on now / next.",
          icon: Clock,
        },
        {
          label: "Attendance Calendar",
          href: "/student/attendance-calendar",
          desc: "Day-by-day attendance view.",
          icon: Calendar,
        },
        {
          label: "Session Overview",
          href: "/student/session-overview",
          desc: "Every completed session with status.",
          icon: List,
        },
        {
          label: "Session Distribution",
          href: "/student/session-distribution",
          desc: "Per-session attendance breakdown.",
          icon: List,
        },
        {
          label: "File Attendance Dispute",
          href: "/student/attendance/dispute",
          desc: "Report a wrong present/absent mark.",
          icon: FileCheck,
        },
      ],
    },
    {
      heading: "Marks & Exams",
      links: [
        {
          label: "Marks & Grades",
          href: "/student/marks",
          desc: "Subject-wise scores and averages.",
          icon: GraduationCap,
        },
        {
          label: "Exam Schedule",
          href: "/student/exams",
          desc: "Upcoming exam dates and venues.",
          icon: Calendar,
        },
        {
          label: "Assignments",
          href: "/student/assignments",
          desc: "Due dates and submission status.",
          icon: FileCheck,
        },
        {
          label: "Study Materials",
          href: "/student/materials",
          desc: "Notes and reference documents.",
          icon: BookOpen,
        },
      ],
    },
    {
      heading: "Academic Status",
      links: [
        {
          label: "Periods & Syllabus",
          href: "/student/academic-status",
          desc: "Every period plus per-subject syllabus completion.",
          icon: ListChecks,
        },
      ],
    },
    {
      heading: "Schedule",
      links: [
        {
          label: "Class Timetable",
          href: "/student/timetable",
          desc: "Weekly class schedule.",
          icon: Calendar,
        },
        {
          label: "My Calendar",
          href: "/student/calendar",
          desc: "Academic events and deadlines.",
          icon: Calendar,
        },
      ],
    },
    {
      heading: "Registration",
      links: [
        {
          label: "Course Registration",
          href: "/student/register",
          desc: "Pick pre-made subjects inside your open window.",
          icon: GraduationCap,
        },
      ],
    },
    {
      heading: "Class",
      links: [
        {
          label: "Class Dashboard",
          href: "/student/class-dashboard",
          desc: "Class-level attendance and requests.",
          icon: Terminal,
        },
        {
          label: "Class Rep (CR) Portal",
          href: "/student/coordinator",
          desc: "CR actions and class requests.",
          icon: Play,
        },
        {
          label: "Class Requests",
          href: "/student/class-requests",
          desc: "Pending class-level requests.",
          icon: List,
        },
      ],
    },
  ];

  return (
    <SakugaPageShell>
      <div className="space-y-4">
        <ContextSituationBar
          roleLabel="Student"
          purpose="See attendance runway, subject risk, deadlines, dues and exam timing in one command centre"
          contextLabel="Academic Command Centre"
          statusSummary="Attendance cushion, subject-by-subject performance, and every pending deadline ranked by urgency."
          why="Acting on the highest-priority items first protects your hall-ticket eligibility and keeps semester arrears from accumulating."
          primaryAction={{
            label: "Attendance Detail",
            href: "/student/attendance",
          }}
          secondaryActions={[
            { label: "Today's Classes", href: "/student/today-class" },
            { label: "Marks & Grades", href: "/student/marks" },
            { label: "Exam Schedule", href: "/student/exams" },
            { label: "Assignments", href: "/student/assignments" },
            { label: "Session Overview", href: "/student/session-overview" },
            {
              label: "File Attendance Dispute",
              href: "/student/attendance/dispute",
            },
          ]}
        />

        {/* Interactive workspace: one clickable card per academic record */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-text-muted uppercase tracking-wider">
            Academic workspace
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {groups.map((group) => (
              <div key={group.heading} className="space-y-2">
                <h3 className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                  {group.heading}
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {group.links.map((link) => (
                    <Card
                      key={link.href}
                      className="min-w-0 cursor-pointer group hover:border-action-primary/50 transition-colors relative"
                    >
                      <CardHeader className="flex flex-row items-start justify-between gap-2 p-3">
                        <div className="flex items-center gap-2">
                          {React.createElement(link.icon, {
                            className:
                              "w-4 h-4 text-text-muted group-hover:text-action-primary",
                          })}
                          <CardTitle className="text-sm font-medium leading-snug">
                            {link.label}
                          </CardTitle>
                        </div>
                      </CardHeader>
                      <CardContent className="p-3 pt-2">
                        <p className="text-[11px] text-text-muted leading-relaxed">
                          {link.desc}
                        </p>
                      </CardContent>
                      {/* Invisible full-card link for keyboard + click navigation */}
                      <Link
                        href={link.href}
                        className="absolute inset-0 z-10"
                      />
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <Suspense fallback={null}>
          <AcademicCommandCentre />
        </Suspense>
        <DrillDownNav
          links={[
            { href: "/student/academics", label: "Academics" },
            { href: "/student/attendance", label: "Attendance" },
            { href: "/student/session-overview", label: "Session Overview" },
            { href: "/student/session-distribution", label: "Distribution" },
            { href: "/student/attendance/dispute", label: "Dispute" },
          ]}
        />
      </div>
    </SakugaPageShell>
  );
}
