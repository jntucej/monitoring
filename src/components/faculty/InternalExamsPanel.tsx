"use client";

/**
 * /faculty/internal-exams — propose internal exam dates for your classes.
 *
 * Backed by /api/faculty/internal-exam/propose (GET own proposals, POST a new
 * proposal). Approval stays with the HOD; this page only submits and tracks.
 *
 * Extracted from the former standalone route page so it can be mounted as a
 * section panel inside /faculty/academics without duplicating the surface.
 */
import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { getAuthHeaders } from "@/lib/utils";
import { CalendarClock, CheckCircle2, Loader2, Send } from "lucide-react";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

interface Proposal {
  id: string;
  class_id: string | null;
  class_label: string | null;
  subject_code: string | null;
  proposed_date: string;
  status: string;
  notes: string | null;
  created_at: string;
}

interface ProposalsResp {
  success: boolean;
  data: { proposals: Proposal[] };
}

const STATUS_VARIANT: Record<string, "success" | "error" | "dayout" | "offline"> = {
  APPROVED: "success",
  SCHEDULED: "success",
  REJECTED: "error",
  PROPOSED: "dayout",
};

const FIELD_CLASS =
  "mt-1.5 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

export default function FacultyInternalExamsPanel({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const list = useApiResource<ProposalsResp>("/api/faculty/internal-exam/propose", {
    ttlMs: 20_000,
  });

  const [classId, setClassId] = useState("");
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const labelFor = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of focusOptions) m.set(o.classId, o.className);
    return (id: string | null) => (id ? m.get(id) ?? id.slice(0, 8) : "—");
  }, [focusOptions]);

  const proposals = list.data?.data?.proposals ?? [];
  const today = new Date().toISOString().slice(0, 10);

  const propose = async () => {
    setError(null);
    setMessage(null);
    if (!classId || !date) {
      setError("Pick a class and a proposed date.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/faculty/internal-exam/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          classId,
          subjectCode: subject.trim() || undefined,
          proposedDate: date,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      setMessage("Proposal sent to your HOD for approval.");
      setDate("");
      setNotes("");
      await list.refresh();
      invalidateApiCache("/api/faculty/internal-exam/propose");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit proposal");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${FACULTY_PAGE_CLASS} space-y-4`}>
      {!embedded && (
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "Academics", href: "/faculty/academics#internal" },
          ]}
        />
      )}
      {embedded && (
        <div>
          <h2 className="text-lg font-semibold text-text-primary">
            Internal exam proposals
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Propose a date for an internal exam. Your HOD approves it before the
            exam branch schedules it.
          </p>
        </div>
      )}

      <FacultyCard title="New proposal" icon={Send}>
        <div className="space-y-3">
          {classesLoading ? (
            <FacultyInlineLoading label="Loading your classes…" />
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No classes are assigned to you yet.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-text-secondary">
                  Class
                  <select
                    value={classId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      const opt = focusOptions.find(
                        (o) => o.classId === e.target.value,
                      );
                      setSubject(opt?.subjects[0] ?? "");
                    }}
                    className={FIELD_CLASS}
                  >
                    <option value="">Select a class…</option>
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>
                        {o.className}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-text-secondary">
                  Subject (optional)
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value.toUpperCase())}
                    placeholder="e.g. DS"
                    className={FIELD_CLASS}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-text-secondary">
                  Proposed date
                  <input
                    type="date"
                    min={today}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-text-secondary">
                  Notes (optional)
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Lab availability, syllabus coverage…"
                    className={FIELD_CLASS}
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={propose}
                disabled={busy}
                className={facultyButtonClass("primary", "md", "w-full sm:w-auto")}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Send className="size-4" aria-hidden="true" />
                )}
                Send proposal
              </button>
            </>
          )}
          {message && (
            <FacultyAlert tone="success">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4" aria-hidden="true" /> {message}
              </span>
            </FacultyAlert>
          )}
          {error && <FacultyAlert tone="danger">{error}</FacultyAlert>}
        </div>
      </FacultyCard>

      <FacultyCard
        title={`My proposals (${proposals.length})`}
        icon={CalendarClock}
      >
        {list.loading ? (
          <FacultyInlineLoading label="Loading proposals…" />
        ) : list.error ? (
          <p className="py-4 text-center text-sm text-action-warning">
            Proposals are unavailable right now ({list.error}).
          </p>
        ) : proposals.length === 0 ? (
          <p className="py-4 text-center text-sm text-text-secondary">
            No proposals submitted yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {proposals.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-text-primary">
                      {p.class_label ?? labelFor(p.class_id)}
                    </span>
                    {p.subject_code && (
                      <Badge variant="offline">{p.subject_code}</Badge>
                    )}
                    <Badge variant={STATUS_VARIANT[p.status] ?? "offline"}>
                      {p.status}
                    </Badge>
                  </div>
                  <div className="mt-0.5 break-words text-xs text-text-secondary">
                    {new Date(`${p.proposed_date}T00:00:00`).toLocaleDateString(
                      undefined,
                      {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      },
                    )}
                    {p.notes ? ` · ${p.notes}` : ""}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </FacultyCard>
    </div>
  );
}
