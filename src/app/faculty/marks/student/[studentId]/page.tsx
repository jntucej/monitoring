"use client";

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
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import {
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  FACULTY_PAGE_CLASS,
  FACULTY_TABLE_WRAPPER,
  FACULTY_TH_CLASS,
  FACULTY_TD_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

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
      <div className={`${FACULTY_PAGE_CLASS} max-w-3xl`}>
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "CIE Marks", href: backHref },
            { label: name },
          ]}
        />
        <FacultyCard>
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <ShieldAlert className="size-6 text-action-warning" aria-hidden="true" />
            <p className="text-sm font-semibold text-text-primary">Class not available</p>
            <p className="max-w-sm text-sm text-text-secondary">
              You are not assigned to this class, so its marks cannot be viewed.
            </p>
            <Link
              href="/faculty/marks"
              className={facultyButtonClass("secondary", "md", "mt-2")}
            >
              Back to my classes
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
          { label: "CIE Marks", href: backHref },
          { label: name },
        ]}
      />

      <FacultyPageHeader
        title={name}
        subtitle={
          <>
            {roll ? `${roll} · ` : ""}
            {selected?.className ?? "Class"}
            {subject ? ` · ${subject}` : ""}
            {term ? ` · ${term}` : ""}
          </>
        }
        actions={
          <Link href={backHref} className={facultyButtonClass("secondary", "md")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to class sheet
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FacultyStatCard label="Overall" value={overall != null ? `${overall}%` : "—"} />
        <FacultyStatCard label="Assessments" value={totals.scored} />
        <FacultyStatCard label="Locked" value={totals.locked} tone="warning" />
      </div>

      <FacultyCard title="Mark history">
        {marks.loading || roster.loading ? (
          <FacultyInlineLoading label="Loading mark history…" />
        ) : marks.error ? (
          <p className="py-6 text-center text-sm text-action-warning">
            Marks are unavailable right now ({marks.error}).
          </p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-secondary">
            No marks have been entered for this student in this window yet.
          </p>
        ) : (
          <>
            {/* Mobile: cards */}
            <ul className="space-y-2 md:hidden">
              {rows.map((r) => {
                const p = pct(r.score, r.max_marks);
                return (
                  <li
                    key={r.id}
                    className="rounded-xl border border-border bg-bg-elevated p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-text-primary">
                          {r.subject_code ?? "General"}
                        </div>
                        <div className="text-xs text-text-muted">
                          {r.exam_type} · {r.academic_year}
                          {r.term ? ` · ${r.term}` : ""}
                        </div>
                      </div>
                      <Badge variant={STATUS_VARIANT[r.status] ?? "offline"}>
                        {r.status}
                      </Badge>
                    </div>
                    <div className="mt-1.5 text-sm tabular-nums text-text-primary">
                      {r.score != null ? `${r.score} / ${r.max_marks}` : "—"}
                      {p != null && (
                        <span className="ml-1.5 text-xs text-text-muted">({p}%)</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop: table */}
            <div className={`${FACULTY_TABLE_WRAPPER} hidden md:block`}>
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border bg-bg-elevated">
                    <th className={FACULTY_TH_CLASS}>Subject</th>
                    <th className={FACULTY_TH_CLASS}>Exam</th>
                    <th className={FACULTY_TH_CLASS}>Year / Term</th>
                    <th className={FACULTY_TH_CLASS}>Status</th>
                    <th className={`${FACULTY_TH_CLASS} text-right`}>Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const p = pct(r.score, r.max_marks);
                    return (
                      <tr key={r.id}>
                        <td className={`${FACULTY_TD_CLASS} font-medium`}>
                          {r.subject_code ?? "General"}
                        </td>
                        <td className={`${FACULTY_TD_CLASS} text-text-secondary`}>
                          {r.exam_type}
                        </td>
                        <td className={`${FACULTY_TD_CLASS} text-text-secondary`}>
                          {r.academic_year}
                          {r.term ? ` · ${r.term}` : ""}
                        </td>
                        <td className={FACULTY_TD_CLASS}>
                          <Badge variant={STATUS_VARIANT[r.status] ?? "offline"}>
                            {r.status}
                          </Badge>
                        </td>
                        <td className={`${FACULTY_TD_CLASS} text-right tabular-nums`}>
                          {r.score != null ? `${r.score} / ${r.max_marks}` : "—"}
                          {p != null && (
                            <span className="ml-1 text-xs text-text-muted">({p}%)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </FacultyCard>

      <DrillDownNav links={[{ href: "/faculty", label: "Home" }]} />
    </div>
  );
}

export default function FacultyStudentMarkPage() {
  return (
    <Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading student marks…" />
        </div>
      }
    >
      <StudentMarkDetail />
    </Suspense>
  );
}
