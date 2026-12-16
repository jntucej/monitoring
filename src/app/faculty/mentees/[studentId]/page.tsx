"use client";

/**
 * /faculty/mentees/[studentId] — one mentee's advising summary.
 *
 * Drill-down from the mentee cohort. The summary (attendance %, SGPA,
 * registration status, risk flag) comes from the same gatekeeper state the
 * cohort list reads, so the detail never disagrees with the list. The page
 * preserves context with a breadcrumb trail and always offers a next step:
 * open the class attendance sheet or the CIE marks sheet.
 *
 * Longitudinal counseling notes are written from the cohort drawer
 * (`/api/faculty/mentees/act`); there is no read endpoint for them yet, so
 * this page states that gap rather than inventing history.
 */

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import {
  AlertTriangle,
  ArrowLeft,
  ClipboardList,
  ShieldAlert,
} from "lucide-react";
import {
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

function MenteeDetail() {
  const params = useParams<{ studentId: string }>();
  const studentId = decodeURIComponent(String(params?.studentId ?? ""));
  const { state, loading, error } = useFacultyGatekeeper(true);

  if (loading && !state) {
    return (
      <div className={FACULTY_PAGE_CLASS}>
        <FacultyInlineLoading label="Loading mentee…" />
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className={`${FACULTY_PAGE_CLASS} max-w-3xl`}>
        <FacultyCard>
          <p className="py-8 text-center text-sm text-action-warning">
            Mentee data is unavailable right now ({error}).
          </p>
        </FacultyCard>
      </div>
    );
  }

  const mentee = state?.mentees.find((m) => m.studentId === studentId) ?? null;

  if (!mentee) {
    return (
      <div className={`${FACULTY_PAGE_CLASS} max-w-3xl`}>
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "Mentees", href: "/faculty/mentees" },
            { label: "Not found" },
          ]}
        />
        <FacultyCard>
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <ShieldAlert className="size-6 text-action-warning" aria-hidden="true" />
            <p className="text-sm font-semibold text-text-primary">Mentee not found</p>
            <p className="max-w-sm text-sm text-text-secondary">
              This student is not in your active mentee cohort.
            </p>
            <Link
              href="/faculty/mentees"
              className={facultyButtonClass("secondary", "md", "mt-2")}
            >
              Back to mentees
            </Link>
          </div>
        </FacultyCard>
      </div>
    );
  }

  return (
    <div className={`${FACULTY_PAGE_CLASS} max-w-4xl`}>
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Mentees", href: "/faculty/mentees" },
          { label: mentee.name },
        ]}
      />

      <FacultyPageHeader
        title={mentee.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{mentee.roll}</span>
            {mentee.atRisk && (
              <span className="inline-flex items-center gap-1 text-action-danger">
                <AlertTriangle className="size-3.5" aria-hidden="true" /> At risk
              </span>
            )}
          </span>
        }
        actions={
          <Link href="/faculty/mentees" className={facultyButtonClass("secondary", "md")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to mentees
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <FacultyStatCard
          label="Attendance (60d)"
          value={mentee.attendancePct != null ? `${mentee.attendancePct}%` : "—"}
        />
        <FacultyStatCard
          label="SGPA"
          value={mentee.sgpa != null ? mentee.sgpa : "—"}
        />
        <FacultyCard>
          <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Registration
          </div>
          <div className="mt-2">
            <Badge variant={mentee.regStatus === "ACTIVE" ? "success" : "dayout"}>
              {mentee.regStatus === "ACTIVE" ? "Active" : mentee.regStatus}
            </Badge>
          </div>
        </FacultyCard>
        <FacultyCard>
          <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Risk
          </div>
          <div className="mt-2">
            <Badge variant={mentee.atRisk ? "error" : "success"}>
              {mentee.atRisk ? "At risk" : "On track"}
            </Badge>
          </div>
        </FacultyCard>
      </div>

      <FacultyCard title="Next steps" icon={ClipboardList}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            href="/faculty/attendance"
            className={facultyButtonClass("secondary", "md", "justify-between")}
          >
            Open class attendance →
          </Link>
          <Link
            href="/faculty/marks"
            className={facultyButtonClass("secondary", "md", "justify-between")}
          >
            Open CIE marks →
          </Link>
        </div>
      </FacultyCard>

      <p className="text-xs text-text-secondary">
        Counseling notes are captured from the mentee cohort drawer. A read-only note
        history is not exposed by the API yet.
      </p>

      <DrillDownNav links={[{ href: "/faculty", label: "Home" }]} />
    </div>
  );
}

export default function FacultyMenteeDetailPage() {
  return (
    <Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading mentee…" />
        </div>
      }
    >
      <MenteeDetail />
    </Suspense>
  );
}
