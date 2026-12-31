"use client";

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
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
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
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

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
      <div className={`${FACULTY_PAGE_CLASS} max-w-3xl`}>
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "Today's periods", href: "/faculty" },
            { label: `Period ${periodNo || "—"}` },
          ]}
        />
        <FacultyCard>
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <ShieldAlert className="size-6 text-action-warning" aria-hidden="true" />
            <p className="text-sm font-semibold text-text-primary">Period not found</p>
            <p className="max-w-sm text-sm text-text-secondary">
              This period is not in your schedule for today.
            </p>
            <Link href="/faculty" className={facultyButtonClass("secondary", "md", "mt-2")}>
              Back to workbench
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
          { label: "Today's periods", href: "/faculty" },
          { label: `Period ${periodNo || "—"}` },
        ]}
      />

      <FacultyPageHeader
        title={`Period ${periodNo || "—"} · ${className}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {start && !!end && (
              <span>
                {start}–{end}
              </span>
            )}
            {hall && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden="true" /> {hall}
              </span>
            )}
            {subjects.map((s) => (
              <Badge key={s} variant="offline">
                {s}
              </Badge>
            ))}
          </span>
        }
        actions={
          <Link href="/faculty" className={facultyButtonClass("secondary", "md")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to workbench
          </Link>
        }
      />

      {stateError && (
        <FacultyAlert tone="warning">
          Live schedule is unavailable ({stateError}). Showing what is cached.
        </FacultyAlert>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FacultyStatCard
          label="Roster"
          value={roster.loading ? "…" : totalStudents}
          icon={Users}
        />
        <FacultyStatCard
          label="Present today"
          value={todayPresent}
          tone="success"
          icon={CheckCircle2}
        />
        <FacultyStatCard
          label="Absent today"
          value={todayAbsent}
          tone="danger"
          icon={ShieldAlert}
        />
      </div>

      <FacultyCard title="Start this period" icon={Play}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link href={liveHref} className={facultyButtonClass("primary", "md")}>
            <Play className="size-4" aria-hidden="true" /> Open live attendance
          </Link>
          <Link
            href="/faculty/attendance"
            className={facultyButtonClass("secondary", "md")}
          >
            <ClipboardList className="size-4" aria-hidden="true" /> Attendance register
          </Link>
          <Link
            href="/faculty/attendance/take"
            className={facultyButtonClass("secondary", "md")}
          >
            <CheckCircle2 className="size-4" aria-hidden="true" /> Take attendance
          </Link>
          <Link href={marksHref} className={facultyButtonClass("secondary", "md")}>
            <BookOpen className="size-4" aria-hidden="true" /> CIE marks
          </Link>
          <Link
            href={materialsHref}
            className={facultyButtonClass("secondary", "md")}
          >
            <DoorOpen className="size-4" aria-hidden="true" /> Materials
          </Link>
        </div>
      </FacultyCard>

      <FacultyCard
        title="Roster"
        icon={Users}
        action={
          <Link
            href="/faculty/attendance"
            className="inline-flex min-h-11 items-center text-xs font-semibold text-action-info hover:underline sm:min-h-0"
          >
            Per-student status →
          </Link>
        }
      >
        {roster.loading ? (
          <FacultyInlineLoading label="Loading roster…" />
        ) : roster.error ? (
          <FacultyAlert tone="warning">
            Roster is unavailable right now ({roster.error}).
          </FacultyAlert>
        ) : students.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-secondary">
            No students are on this class roster yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {students.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span className="min-w-0 truncate text-text-primary">{s.name}</span>
                <span className="shrink-0 font-mono text-xs text-text-secondary">
                  {s.roll ?? "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </FacultyCard>

      <DrillDownNav
        links={[
          { href: "/faculty", label: "Home" },
          { href: "/faculty/attendance", label: "Attendance" },
          { href: "/faculty/schedule", label: "Schedule" },
        ]}
      />
    </div>
  );
}

export default function FacultyPeriodPage() {
  return (
    <Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading period…" />
        </div>
      }
    >
      <PeriodDetail />
    </Suspense>
  );
}
