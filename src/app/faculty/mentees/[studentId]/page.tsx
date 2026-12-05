"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { AlertTriangle, ArrowLeft, ClipboardList, Loader2, ShieldAlert } from "lucide-react";

function MenteeDetail() {
  const params = useParams<{ studentId: string }>();
  const studentId = decodeURIComponent(String(params?.studentId ?? ""));
  const { state, loading, error } = useFacultyGatekeeper(true);

  if (loading && !state) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading mentee…
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardContent className="py-10 text-center text-sm text-amber-700">
            Mentee data is unavailable right now ({error}).
          </CardContent>
        </Card>
      </div>
    );
  }

  const mentee = state?.mentees.find((m) => m.studentId === studentId) ?? null;

  if (!mentee) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "Mentees", href: "/faculty/mentees" },
            { label: "Not found" },
          ]}
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <ShieldAlert className="h-6 w-6 text-amber-600" />
            <p className="text-sm font-medium text-text-primary">Mentee not found</p>
            <p className="max-w-sm text-sm text-text-secondary">
              This student is not in your active mentee cohort.
            </p>
            <Link href="/faculty/mentees" className="mt-1 text-sm text-sky-600 hover:underline">
              Back to mentees
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Mentees", href: "/faculty/mentees" },
          { label: mentee.name },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">{mentee.name}</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {mentee.roll}
            {mentee.atRisk && (
              <span className="ml-2 inline-flex items-center gap-1 text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5" /> At risk
              </span>
            )}
          </p>
        </div>
        <Link
          href="/faculty/mentees"
          className="inline-flex items-center gap-1 text-sm text-sky-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to mentees
        </Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Attendance (60d)</div>
            <div className="text-lg font-semibold text-text-primary">
              {mentee.attendancePct != null ? `${mentee.attendancePct}%` : "—"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">SGPA</div>
            <div className="text-lg font-semibold text-text-primary">
              {mentee.sgpa != null ? mentee.sgpa : "—"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Registration</div>
            <div className="mt-1">
              <Badge variant={mentee.regStatus === "ACTIVE" ? "success" : "dayout"}>
                {mentee.regStatus === "ACTIVE" ? "Active" : mentee.regStatus}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Risk</div>
            <div className="mt-1">
              <Badge variant={mentee.atRisk ? "error" : "success"}>
                {mentee.atRisk ? "At risk" : "On track"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4" /> Next steps
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          <Link
            href="/faculty/attendance"
            className="rounded-lg border border-border px-3 py-2 text-sm text-text-primary transition-colors hover:bg-surface-2"
          >
            Open class attendance →
          </Link>
          <Link
            href="/faculty/marks"
            className="rounded-lg border border-border px-3 py-2 text-sm text-text-primary transition-colors hover:bg-surface-2"
          >
            Open CIE marks →
          </Link>
        </CardContent>
      </Card>

      <p className="text-xs text-text-secondary">
        Counseling notes are captured from the mentee cohort drawer. A read-only
        note history is not exposed by the API yet.
      </p>      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}

export default function FacultyMenteeDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading mentee…
        </div>
      }
    >
      <MenteeDetail />
    </Suspense>
  );
}