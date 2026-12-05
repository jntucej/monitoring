"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /faculty/marks/student/[studentId] — one student's mark history.
 *
 * The drill-down from the class marks sheet. Context is preserved by the
 * breadcrumb trail and by carrying the exam window (classId / subject /
 * examType / academicYear / term) in the URL, so a refresh or a shared link
 * lands on exactly this student in exactly this window.
 *
 * Data source is the same class-scoped `/api/faculty/marks` read the sheet
 * uses — no new endpoint, no client-side invention. The roster supplies the
 * name/roll when the student has no marks yet.
 */

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";

interface MarkRow {
  id: string;
  student_id: string;
  roll: string | null;
  name: string | null;
  subject_code: string | null;
  exam_type: string;
  academic_year: number;
  term: string | null;
  max_marks: string | number;
  score: string | number | null;
  status: string;
}

interface MarksResp {
  success: boolean;
  data: { marks: MarkRow[] };
}

interface MyClassResp {
  success: boolean;
  data: {
    classRow: { id: string; name: string | null; year: number; section: string };
    students: { id: string; name: string; roll: string | null }[];
  };
}

const STATUS_VARIANT: Record<string, "success" | "offline" | "dayout" | "error"> = {
  PUBLISHED: "success",
  LOCKED: "offline",
  SUBMITTED: "dayout",
  DRAFT: "dayout",
};

function pct(score: string | number | null, max: string | number): number | null {
  if (score == null) return null;
  const m = Number(max);
  if (!Number.isFinite(m) || m <= 0) return null;
  return Math.round((Number(score) / m) * 100);
}

function StudentMarkDetail() {
  const params = useParams<{ studentId: string }>();
  const studentId = decodeURIComponent(String(params?.studentId ?? ""));

  const [classId] = useUrlState("classId");
  const [subject] = useUrlState("subject");
  const [examType] = useUrlState("examType", "INTERNAL");
  const [academicYear] = useUrlState("academicYear", String(new Date().getFullYear()));
  const [term] = useUrlState("term");

  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const selected = focusOptions.find((o) => o.classId === classId) ?? null;

  const roster = useApiResource<MyClassResp>(
    classId ? `/api/faculty/my-class/${encodeURIComponent(classId)}` : null,
    { ttlMs: 30_000 },
  );
  const marks = useApiResource<MarksResp>(
    classId ? `/api/faculty/marks?classId=${encodeURIComponent(classId)}` : null,
    { ttlMs: 15_000 },
  );

  const allRows = marks.data?.data?.marks ?? [];
  const rows = useMemo(
    () =>
      allRows
        .filter((r) => r.student_id === studentId)
        .filter((r) => r.exam_type === examType)
        .filter((r) => Number(r.academic_year) === Number(academicYear))
        .filter((r) => (subject ? (r.subject_code ?? "") === subject : true))
        .filter((r) => (term ? (r.term ?? "") === term : true))
        .sort((a, b) => {
          const s = (a.subject_code ?? "").localeCompare(b.subject_code ?? "");
          if (s !== 0) return s;
          return Number(a.academic_year) - Number(b.academic_year);
        }),
    [allRows, studentId, subject, term],
  );

  const student =
    roster.data?.data?.students.find((s) => s.id === studentId) ?? null;
  const name = student?.name ?? rows.find((r) => r.name)?.name ?? "Student";
  const roll = student?.roll ?? rows.find((r) => r.roll)?.roll ?? null;

  const totals = rows.reduce(
    (acc, r) => {
      if (r.score != null) {
        acc.score += Number(r.score);
        acc.max += Number(r.max_marks);
        acc.scored += 1;
      }
      if (r.status === "LOCKED") acc.locked += 1;
      return acc;
    },
    { score: 0, max: 0, scored: 0, locked: 0 },
  );
  const overall = pct(totals.score, totals.max);

  const backHref = `/faculty/marks${classId ? `?classId=${encodeURIComponent(classId)}` : ""}`;

  // Permission / scope: the class must be one of the caller's own classes.
  if (!classesLoading && classId && focusOptions.length > 0 && !selected) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "CIE Marks", href: backHref },
            { label: name },
          ]}
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <ShieldAlert className="h-6 w-6 text-amber-600" />
            <p className="text-sm font-medium text-text-primary">Class not available</p>
            <p className="max-w-sm text-sm text-text-secondary">
              You are not assigned to this class, so its marks cannot be viewed.
            </p>
            <Link href="/faculty/marks" className="mt-1 text-sm text-sky-600 hover:underline">
              Back to my classes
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
          { label: "CIE Marks", href: backHref },
          { label: name },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">{name}</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {roll ? `${roll} · ` : ""}
            {selected?.className ?? "Class"}
            {subject ? ` · ${subject}` : ""}
            {term ? ` · ${term}` : ""}
          </p>
        </div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-sm text-sky-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to class sheet
        </Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Overall</div>
            <div className="text-lg font-semibold text-text-primary">
              {overall != null ? `${overall}%` : "—"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Assessments</div>
            <div className="text-lg font-semibold text-text-primary">{totals.scored}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3">
            <div className="text-xs text-text-secondary">Locked</div>
            <div className="text-lg font-semibold text-text-primary">{totals.locked}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mark history</CardTitle>
        </CardHeader>
        <CardContent>
          {marks.loading || roster.loading ? (
            <p className="flex items-center justify-center gap-2 py-6 text-sm text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading mark history…
            </p>
          ) : marks.error ? (
            <p className="py-6 text-center text-sm text-amber-700">
              Marks are unavailable right now ({marks.error}).
            </p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-text-secondary">
              No marks have been entered for this student in this window yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-secondary">
                    <th className="py-2 pr-2">Subject</th>
                    <th className="py-2 pr-2">Exam</th>
                    <th className="py-2 pr-2">Year / Term</th>
                    <th className="py-2 pr-2">Status</th>
                    <th className="py-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const p = pct(r.score, r.max_marks);
                    return (
                      <tr key={r.id}>
                        <td className="py-2 pr-2 font-medium text-text-primary">
                          {r.subject_code ?? "General"}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">{r.exam_type}</td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {r.academic_year}
                          {r.term ? ` · ${r.term}` : ""}
                        </td>
                        <td className="py-2 pr-2">
                          <Badge variant={STATUS_VARIANT[r.status] ?? "offline"}>{r.status}</Badge>
                        </td>
                        <td className="py-2 text-right tabular-nums text-text-primary">
                          {r.score != null ? `${r.score} / ${r.max_marks}` : "—"}
                          {p != null && (
                            <span className="ml-1 text-xs text-text-secondary">({p}%)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}

export default function FacultyStudentMarkPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading student marks…
        </div>
      }
    >
      <StudentMarkDetail />
    </Suspense>
  );
}