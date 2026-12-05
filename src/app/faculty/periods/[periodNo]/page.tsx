"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /faculty/periods/[periodNo]?classId=... — one of today's teaching periods.
 *
 * The drill-down from the "Today's periods" card on /faculty. It answers
 * "what is this period, who is in it, and what can I do next" without losing
 * the day context: the breadcrumb trail and the classId/periodNo query keep
 * the exact period addressable, and every action carries the class forward.
 *
 * Data: the same `/api/faculty/state` read the dashboard uses (period time,
 * hall, class) + `/api/faculty/my-class/:id` (roster + today's counts). No new
 * endpoint, no invented roster.
 */

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource } from "@/hooks/useApiResource";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  DoorOpen,
  Loader2,
  MapPin,
  Play,
  ShieldAlert,
  Users,
} from "lucide-react";

interface MyClassResp {
  success: boolean;
  data: {
    classRow: { id: string; name: string | null; year: number; section: string };
    students: { id: string; name: string; roll: string | null }[];
    totalStudents: number;
    todayPresent: number;
    todayAbsent: number;
    weekPresent?: number;
    weekAbsent?: number;
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function PeriodDetail() {
  const params = useParams<{ periodNo: string }>();
  const periodNo = Number(params?.periodNo ?? 0);
  const [classId] = useUrlState("classId");

  const { state, loading: stateLoading, error: stateError } = useFacultyState();
  const { focusOptions } = useMyClassesFocus();

  const todayPeriod = useMemo(
    () =>
      state?.today.find(
        (p) => p.periodNo === periodNo && (!classId || p.classId === classId),
      ) ?? null,
    [state, periodNo, classId],
  );

  const scopeClass = focusOptions.find((o) => o.classId === classId) ?? null;
  const subjects = scopeClass?.subjects ?? [];
  const className = todayPeriod?.className ?? scopeClass?.className ?? "Class";
  const start = todayPeriod?.start ?? "";
  const end = todayPeriod?.end ?? "";
  const hall = todayPeriod?.hall ?? scopeClass?.room ?? null;

  const roster = useApiResource<MyClassResp>(
    classId && UUID_RE.test(classId)
      ? `/api/faculty/my-class/${encodeURIComponent(classId)}`
      : null,
    { ttlMs: 30_000 },
  );

  const students = roster.data?.data?.students ?? [];
  const totalStudents = roster.data?.data?.totalStudents ?? 0;
  const todayPresent = roster.data?.data?.todayPresent ?? 0;
  const todayAbsent = roster.data?.data?.todayAbsent ?? 0;

  const liveHref = `/faculty/attendance/live?classId=${encodeURIComponent(classId)}&periodNo=${periodNo}`;
  const marksHref = `/faculty/marks?classId=${encodeURIComponent(classId)}`;
  const materialsHref = `/faculty/materials?class=${encodeURIComponent(classId)}`;

  // Not a period in the caller's day → explicit, non-destructive state.
  if (!stateLoading && state && !todayPeriod) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "Today's periods", href: "/faculty" },
            { label: `Period ${periodNo || "—"}` },
          ]}
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <ShieldAlert className="h-6 w-6 text-amber-600" />
            <p className="text-sm font-medium text-text-primary">Period not found</p>
            <p className="max-w-sm text-sm text-text-secondary">
              This period is not in your schedule for today.
            </p>
            <Link href="/faculty" className="mt-1 text-sm text-sky-600 hover:underline">
              Back to workbench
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
          { label: "Today's periods", href: "/faculty" },
          { label: `Period ${periodNo || "—"}` },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">
            Period {periodNo || "—"} · {className}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-secondary">
            {start && end && (
              <span>
                {start}–{end}
              </span>
            )}
            {hall && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {hall}
              </span>
            )}
            {subjects.map((s) => (
              <Badge key={s} variant="offline">
                {s}
              </Badge>
            ))}
          </p>
        </div>
        <Link
          href="/faculty"
          className="inline-flex items-center gap-1 text-sm text-sky-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to workbench
        </Link>
      </header>

      {stateError && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          Live schedule is unavailable ({stateError}). Showing what is cached.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Roster</div>
            <div className="text-lg font-semibold text-text-primary">
              {roster.loading ? "…" : totalStudents}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Present today</div>
            <div className="text-lg font-semibold text-emerald-600">{todayPresent}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Absent today</div>
            <div className="text-lg font-semibold text-rose-600">{todayAbsent}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Start this period</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          <Link
            href={liveHref}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-action-primary px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-95"
          >
            <Play className="h-4 w-4" /> Open live attendance
          </Link>
          <Link
            href="/faculty/attendance"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-text-primary transition-colors hover:bg-surface-2"
          >
            <ClipboardList className="h-4 w-4" /> Attendance register
          </Link>
          <Link
            href="/faculty/attendance/take"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-text-primary transition-colors hover:bg-surface-2"
          >
            <CheckCircle2 className="h-4 w-4" /> Take attendance
          </Link>
          <Link
            href={marksHref}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-text-primary transition-colors hover:bg-surface-2"
          >
            <BookOpen className="h-4 w-4" /> CIE marks
          </Link>
          <Link
            href={materialsHref}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-text-primary transition-colors hover:bg-surface-2"
          >
            <DoorOpen className="h-4 w-4" /> Materials
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" /> Roster
          </CardTitle>
          <Link href="/faculty/attendance" className="text-xs text-sky-600 hover:underline">
            Per-student status →
          </Link>
        </CardHeader>
        <CardContent>
          {roster.loading ? (
            <p className="flex items-center justify-center gap-2 py-6 text-sm text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading roster…
            </p>
          ) : roster.error ? (
            <p className="py-6 text-center text-sm text-amber-700">
              Roster is unavailable right now ({roster.error}).
            </p>
          ) : students.length === 0 ? (
            <p className="py-6 text-center text-sm text-text-secondary">
              No students are on this class roster yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {students.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="text-text-primary">{s.name}</span>
                  <span className="font-mono text-xs text-text-secondary">{s.roll ?? "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}

export default function FacultyPeriodPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading period…
        </div>
      }
    >
      <PeriodDetail />
    </Suspense>
  );
}