"use client";

/**
 * /faculty/internal-exams — propose internal exam dates for your classes.
 *
 * Backed by /api/faculty/internal-exam/propose (GET own proposals, POST a new
 * proposal). Approval stays with the HOD; this page only submits and tracks.
 *
 * Extracted from the former standalone route page so it can be mounted as a
 * tab panel inside /faculty/academics without duplicating the surface.
 */
import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { getAuthHeaders } from "@/lib/utils";
import { CalendarClock, CheckCircle2, Loader2, Send } from "lucide-react";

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

export default function FacultyInternalExamsPanel({ embedded = false }: { embedded?: boolean }) {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const list = useApiResource<ProposalsResp>("/api/faculty/internal-exam/propose", { ttlMs: 20_000 });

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
    <div className="space-y-4">
      {!embedded && (
        <Breadcrumbs
          items={[
            { label: "Workbench", href: "/faculty" },
            { label: "Academics", href: "/faculty/academics?tab=internal" },
          ]}
        />
      )}
      {embedded && (
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Internal exam proposals</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Propose a date for an internal exam. Your HOD approves it before the exam branch schedules it.
          </p>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="h-4 w-4" /> New proposal
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {classesLoading ? (
            <p className="text-sm text-text-secondary">Loading your classes…</p>
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">No classes are assigned to you yet.</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-text-secondary">
                  Class
                  <select
                    value={classId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      const opt = focusOptions.find((o) => o.classId === e.target.value);
                      setSubject(opt?.subjects[0] ?? "");
                    }}
                    className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                  >
                    <option value="">Select a class…</option>
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>{o.className}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-text-secondary">
                  Subject (optional)
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value.toUpperCase())}
                    placeholder="e.g. DS"
                    className="mt-1"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-text-secondary">
                  Proposed date
                  <Input
                    type="date"
                    min={today}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1"
                  />
                </label>
                <label className="text-xs text-text-secondary">
                  Notes (optional)
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Lab availability, syllabus coverage…"
                    className="mt-1"
                  />
                </label>
              </div>

              <Button onClick={propose} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send proposal
              </Button>
            </>
          )}
          {message && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> {message}
            </p>
          )}
          {error && <p className="text-sm text-rose-600">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4" /> My proposals ({proposals.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {list.loading ? (
            <p className="py-4 text-center text-sm text-text-secondary">Loading proposals…</p>
          ) : list.error ? (
            <p className="py-4 text-center text-sm text-amber-700">
              Proposals are unavailable right now ({list.error}).
            </p>
          ) : proposals.length === 0 ? (
            <p className="py-4 text-center text-sm text-text-secondary">No proposals submitted yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {proposals.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-text-primary">
                        {p.class_label ?? labelFor(p.class_id)}
                      </span>
                      {p.subject_code && <Badge variant="offline">{p.subject_code}</Badge>}
                      <Badge variant={STATUS_VARIANT[p.status] ?? "offline"}>{p.status}</Badge>
                    </div>
                    <div className="mt-0.5 text-xs text-text-secondary">
                      {new Date(`${p.proposed_date}T00:00:00`).toLocaleDateString(undefined, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {p.notes ? ` · ${p.notes}` : ""}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}