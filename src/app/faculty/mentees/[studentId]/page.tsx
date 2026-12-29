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
 * Course-registration advising: the advisor approves or rejects the
 * mentee's PENDING_ADVISOR course rows via /api/faculty/registrations/advise
 * (stage 1 of the 3-stage pipeline → PENDING_HOD). The pending rows are read
 * live from the student's own registration endpoint; the regulation code is
 * resolved from the advisor's class scope (my-classes) so the advisor never
 * types a regulation id.
 *
 * Longitudinal counseling notes are written from the cohort drawer
 * (`/api/faculty/mentees/act`); there is no read endpoint for them yet, so
 * this page states that gap rather than inventing history.
 */

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardList,
  Loader2,
  ShieldAlert,
  X,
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

/** One course-registration row (advisor's scoped view of the mentee). */
interface PendingRegistration {
  id: string;
  course_code: string;
  course_name: string;
  credits: number;
  category: string;
  status: string;
}

interface AdvisableResp {
  success: boolean;
  data: {
    studentId: string;
    semesterNo: number;
    regulationId: string;
    registrations: PendingRegistration[];
  };
}

interface MyClassesResp {
  success: boolean;
  data: Array<{ id: string; regulation: string | null }>;
}

function MenteeDetail() {
  const params = useParams<{ studentId: string }>();
  const studentId = decodeURIComponent(String(params?.studentId ?? ""));
  const { state, loading, error } = useFacultyGatekeeper(true);

  // Regulation code for the advising action: resolved from the advisor's own
  // class scope (my-classes) so no id is ever typed by hand.
  const { data: myClasses } = useApiResource<MyClassesResp>("/api/faculty/my-classes", {
    ttlMs: 120_000,
  });
  const regulationId = useMemo(() => {
    const rows = myClasses?.data ?? [];
    return rows.find((r) => r.regulation)?.regulation ?? null;
  }, [myClasses]);

  // The mentee's course registrations, read through the advisor-scoped GET on
  // the same endpoint that acts on them (server guards to own mentees).
  const {
    data: regRes,
    loading: regLoading,
    refresh: regRefresh,
  } = useApiResource<AdvisableResp>(
    studentId && regulationId
      ? `/api/faculty/registrations/advise?studentId=${encodeURIComponent(studentId)}&semesterNo=1&regulationId=${encodeURIComponent(regulationId)}`
      : null,
    { ttlMs: 30_000 },
  );
  const pending = useMemo(
    () => (regRes?.data?.registrations ?? []).filter((r) => r.status === "PENDING_ADVISOR"),
    [regRes],
  );

  const [advising, setAdvising] = useState<"approve" | "reject" | null>(null);
  const [adviseMsg, setAdviseMsg] = useState<string | null>(null);
  const [adviseError, setAdviseError] = useState<string | null>(null);

  const advise = async (approve: boolean) => {
    if (!regulationId) return;
    setAdvising(approve ? "approve" : "reject");
    setAdviseMsg(null);
    setAdviseError(null);
    try {
      const res = await fetch("/api/faculty/registrations/advise", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          studentId,
          semesterNo: regRes?.data?.semesterNo ?? 1,
          regulationId,
          approve,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      setAdviseMsg(
        approve
          ? `Approved ${json.data?.courseCount ?? 0} course(s) — now awaiting HOD.`
          : `Rejected ${json.data?.courseCount ?? 0} course(s).`,
      );
      await regRefresh();
    } catch (e) {
      setAdviseError(e instanceof Error ? e.message : "Could not process the registration");
    } finally {
      setAdvising(null);
    }
  };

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

      <FacultyCard
        title="Course registration advising"
        description={
          regulationId
            ? `${regulationId} · semester ${regRes?.data?.semesterNo ?? 1}`
            : "Regulation not resolved from your class scope"
        }
        icon={ClipboardList}
      >
        {adviseMsg && (
          <FacultyAlert tone="success" className="mb-3">{adviseMsg}</FacultyAlert>
        )}
        {adviseError && (
          <FacultyAlert tone="danger" className="mb-3">{adviseError}</FacultyAlert>
        )}
        {!regulationId ? (
          <p className="text-sm text-text-secondary">
            No regulation is configured on your assigned classes, so course
            registration advising is unavailable for this mentee.
          </p>
        ) : regLoading ? (
          <FacultyInlineLoading label="Loading registrations…" />
        ) : pending.length === 0 ? (
          <p className="text-sm text-text-secondary">
            No PENDING_ADVISOR course registrations for this mentee.
          </p>
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-border">
              {pending.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-text-primary">
                      {r.course_code} · {r.course_name}
                    </div>
                    <div className="text-xs text-text-muted">
                      {r.category} · {r.credits} cr · {r.status}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void advise(true)}
                disabled={advising !== null}
                className={facultyButtonClass("success", "md")}
              >
                {advising === "approve" ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Check className="size-4" aria-hidden="true" />
                )}
                Approve all ({pending.length})
              </button>
              <button
                type="button"
                onClick={() => void advise(false)}
                disabled={advising !== null}
                className={facultyButtonClass("danger", "md")}
              >
                {advising === "reject" ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <X className="size-4" aria-hidden="true" />
                )}
                Reject all
              </button>
            </div>
          </div>
        )}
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
