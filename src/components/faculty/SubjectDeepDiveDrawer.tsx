"use client";

/**
 * SubjectDeepDiveDrawer — the "What & How" slide-over for a configured class.
 *
 * Three sections, all API-driven (zero hardcoded thresholds):
 *   1. Syllabus & Teaching Progress — coverage derived live from the
 *      study materials posted for the subject.
 *   2. Next-Class Plan — the next scheduled session for this class from
 *      /api/faculty/attendance/upcoming (period, window, room, enrolled,
 *      at-risk, confirmation state). No fake "readiness" toggle.
 *   3. Two-way Student ↔ Faculty thread — public knowledge-gap clusters
 *      (answered via /api/faculty/bridge/reply → confirmed_knowledge) and the
 *      private vault of sensitive escalations, kept separate. The server is
 *      the privacy authority; this component never broadcasts a private item.
 *
 * Data: /api/faculty/study-materials, /api/faculty/state/gatekeeper,
 *       /api/faculty/attendance/upcoming, /api/faculty/my-classes.
 */

import { Suspense, useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { getAuthHeaders } from "@/lib/utils";
import {
  BookOpen,
  ScrollText,
  Clock,
  Users,
  MessageSquare,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Send,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  classId: string;
}

interface StudyMaterial {
  id: string;
  class_id: string;
  subject_code: string;
  title: string;
  description: string | null;
  file_url: string;
  faculty_name: string | null;
  created_at: string;
}
interface MaterialsResp {
  success: boolean;
  data: { materials: StudyMaterial[] };
}

interface KnowledgeGap {
  clusterId: string;
  topic: string;
  question: string;
  abstentionCount: number;
  status: string;
  sectionTag: string;
}
interface PrivateDispute {
  disputeId: string;
  roll: string;
  name: string;
  category: string;
  question: string;
  dueAt: string | null;
  slaHours: number | null;
  amendmentReady: boolean;
}
interface GatekeeperResp {
  success: boolean;
  data: {
    knowledgeGaps: KnowledgeGap[];
    privateVault: PrivateDispute[];
  };
}

interface UpcomingSlot {
  classId: string;
  className: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  subjectCode: string | null;
  sessionDate: string;
  confirmationState: string;
  slotStatus: string | null;
  enrolled: number;
  atRisk: number;
  status: string;
}
interface UpcomingResp {
  success: boolean;
  data: {
    confirmed: UpcomingSlot[];
    excluded: UpcomingSlot[];
  };
}

function progressBlock(title: string, completed: number, total: number, label: string) {
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-text-secondary">
          {title} ({label})
        </span>
        <span className="font-mono text-text-primary">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 w-full rounded-full bg-bg-elevated">
        <div className="h-1.5 rounded-full bg-action-primary" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-0.5 text-[10px] text-text-muted">
        {completed} of {total} {label}
      </div>
    </div>
  );
}

function DrawerInner({ isOpen, onClose, classId }: DrawerProps) {
  const { focusOptions } = useMyClassesFocus();
  const option = focusOptions.find((o) => o.classId === classId);
  const subject = option?.subjects?.[0] ?? null;

  const materials = useApiResource<MaterialsResp>(
    classId ? `/api/faculty/study-materials?class_id=${classId}` : null,
    { ttlMs: 60_000 },
  );
  const gate = useApiResource<GatekeeperResp>("/api/faculty/state/gatekeeper", { ttlMs: 60_000 });
  const upcoming = useApiResource<UpcomingResp>(
    classId ? "/api/faculty/attendance/upcoming?days=2" : null,
    { ttlMs: 60_000 },
  );

  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  const allMaterials = materials.data?.data?.materials ?? [];
  const subjectMats = subject
    ? allMaterials.filter((m) => m.subject_code === subject)
    : allMaterials;

  // A unit counts as covered when a study material for the subject is posted.
  // This is the live proxy the API supports; no fabricated unit table.
  const totalUnits = subjectMats.length;
  const coveredUnits = subjectMats.filter((m) => m.file_url && m.file_url !== "").length;

  // Next session for this class. Confirmed slots win; otherwise show the
  // nearest excluded/pending slot so the plan is still visible.
  const slots = [
    ...(upcoming.data?.data?.confirmed ?? []),
    ...(upcoming.data?.data?.excluded ?? []),
  ].filter((s) => s.classId === classId);
  const nextSession = slots[0] ?? null;

  const publicGaps = gate.data?.data?.knowledgeGaps ?? [];
  const privateVault = gate.data?.data?.privateVault ?? [];

  const postAnswer = async () => {
    if (!draft.trim() || publicGaps.length === 0) return;
    setPosting(true);
    try {
      const res = await fetch("/api/faculty/bridge/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          clusterId: publicGaps[0].clusterId,
          body: draft.trim(),
          postPublic: true,
        }),
      });
      if (res.ok) {
        setDraft("");
        invalidateApiCache("/api/faculty/state");
      }
    } finally {
      setPosting(false);
    }
  };

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="What & How — Subject Deep-Dive" placement="right">
      <div className="space-y-5 p-4">
        {option && (
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-action-primary" />
            <span className="text-sm font-semibold text-text-primary">{option.className}</span>
            {subject && (
              <Badge variant="entry" className="text-[10px]">
                {subject}
              </Badge>
            )}
          </div>
        )}

        {/* 1 · Syllabus & Teaching Progress */}
        <section className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
            <ScrollText className="h-3.5 w-3.5" /> Syllabus &amp; Teaching Progress
          </h3>
          {materials.loading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading teaching progress…
            </div>
          ) : totalUnits === 0 ? (
            <p className="text-xs text-text-muted">
              No study materials uploaded for this subject yet — teaching progress is
              empty until the first unit is posted.
            </p>
          ) : (
            <div className="space-y-2 rounded-lg border border-border bg-bg-surface p-3">
              {progressBlock("Theory units", coveredUnits, totalUnits, "completed")}
              <p className="text-[10px] text-text-muted">
                Coverage is derived live from posted study materials. Pending topics
                surface in the thread below.
              </p>
            </div>
          )}
        </section>

        {/* 2 · Next-Class Plan */}
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
            <Clock className="h-3.5 w-3.5" /> Next-Class Plan
          </h3>
          {upcoming.loading ? (
            <p className="flex items-center gap-2 text-xs text-text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading schedule…
            </p>
          ) : nextSession ? (
            <div className="rounded-lg border border-border bg-bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-text-primary">
                  {nextSession.sessionDate} · Period {nextSession.periodNo} ·{" "}
                  {nextSession.startTime}–{nextSession.endTime}
                </span>
                <div className="flex items-center gap-1.5">
                  {nextSession.room && (
                    <Badge variant="entry" className="text-[10px]">
                      {nextSession.room}
                    </Badge>
                  )}
                  <Badge
                    variant={
                      nextSession.confirmationState === "CONFIRMED"
                        ? "success"
                        : nextSession.status === "CANCELLED"
                          ? "error"
                          : "dayout"
                    }
                    className="text-[10px]"
                  >
                    {nextSession.confirmationState === "CONFIRMED"
                      ? "Confirmed"
                      : nextSession.status}
                  </Badge>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-muted">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" /> {nextSession.enrolled} enrolled
                </span>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3 text-action-warning" />{" "}
                  {nextSession.atRisk} at risk
                </span>
                <Link
                  href="/faculty/attendance/pre-class"
                  className="inline-flex items-center gap-1 text-action-primary hover:underline"
                >
                  Confirm in pre-class <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-muted">
              No upcoming session scheduled for this class in the next two days.
            </p>
          )}
        </section>

        {/* 3 · Two-way thread + private vault */}
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
            <MessageSquare className="h-3.5 w-3.5" /> Student ↔ Faculty Thread
          </h3>
          <p className="text-[10px] text-text-muted">
            Public academic answers post with a constraint tag and promote to{" "}
            <code className="font-mono">confirmed_knowledge</code>. Sensitive items stay
            in the private vault and are handled server-side.
          </p>

          {publicGaps.length > 0 && (
            <div className="space-y-1.5">
              {publicGaps.map((g) => (
                <div
                  key={g.clusterId}
                  className="rounded-md border border-border bg-bg-surface px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text-primary">{g.topic}</span>
                    <Badge variant="success" className="text-[9px]">
                      <ShieldCheck className="h-2.5 w-2.5" /> [
                      {g.sectionTag || subject || "Class"} · Official]
                    </Badge>
                  </div>
                  <p className="mt-1 text-text-muted">{g.question}</p>
                </div>
              ))}
            </div>
          )}

          {privateVault.length > 0 && (
            <div className="space-y-1.5 rounded-md border border-rose-300 bg-rose-50 p-2.5 dark:border-rose-800 dark:bg-rose-900/20">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" /> Private vault — never broadcast
              </div>
              {privateVault.map((d) => (
                <div key={d.disputeId} className="text-xs text-rose-700 dark:text-rose-300">
                  <span className="font-medium">{d.category}</span> · {d.name} ({d.roll}) ·{" "}
                  {d.question}
                  {d.dueAt && (
                    <span className="ml-1 text-[10px] opacity-80">
                      · SLA {d.slaHours ?? "—"}h
                    </span>
                  )}
                </div>
              ))}
              <Link
                href="/faculty/academics?tab=bridge"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline dark:text-rose-300"
              >
                Handle in Bridge <ArrowRight className="size-3" />
              </Link>
            </div>
          )}

          {publicGaps.length === 0 && privateVault.length === 0 && (
            <p className="text-xs text-text-muted">No pending thread items for this section.</p>
          )}

          {publicGaps.length > 0 ? (
            <div className="space-y-1.5">
              <Input
                placeholder="Post an academic answer (promotes to confirmed_knowledge)…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <Button size="sm" onClick={postAnswer} disabled={posting || !draft.trim()}>
                {posting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Post
              </Button>
            </div>
          ) : (
            <p className="text-[11px] text-text-muted">
              No public question is open. Private (marks / medical / condonation) items
              are answered in the Bridge private vault, never here.
            </p>
          )}
        </section>
      </div>
    </Drawer>
  );
}

export function SubjectDeepDiveDrawer(props: DrawerProps) {
  return (
    <Suspense fallback={null}>
      <DrawerInner {...props} />
    </Suspense>
  );
}
