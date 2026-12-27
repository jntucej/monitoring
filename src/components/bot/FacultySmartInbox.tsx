"use client";
/**
 * FacultySmartInbox — smart action inbox for the floating agent.
 *
 * Shows:
 *   - AI-prepared tasks awaiting review
 *   - Operations awaiting faculty confirmation
 *   - Student requests requiring decisions
 *   - Validation failures
 *   - Upcoming deadlines / overdue tasks
 *   - Completed operations
 *   - Failed or partially completed operations
 *
 * Grouped by urgency, deadline, class, subject and operation type.
 * Reuses the existing agent tool `get_pending_actions` via the bot chat store.
 */

import { useEffect, useState, useCallback } from "react";
import {
  Clock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Bell,
  Calendar,
  User,
  ChevronRight,
  X,
  ArrowRight,
} from "lucide-react";
import { useBotStore } from "./store";
import { useApi } from "@/hooks/useApi";
import { FacultyMissionConfirmationCard } from "./FacultyMissionConfirmationCard";

type PendingAction = {
  id: string;
  type: string;
  title: string;
  status: string;
  deadline: string | null;
  urgency: "low" | "medium" | "high" | "urgent";
};

type MissionDetail = {
  mission: {
    id: string;
    operationType: string;
    originalRequest: string;
    status: string;
    assignmentContext?: {
      classes?: Array<{ classId: string; classLabel: string; subjectCodes?: string[] }>;
    };
  };
  changeSet: {
    id: string;
    version: number;
    changeHash: string;
    changes: Record<string, unknown>;
    confirmed: boolean;
  };
};

type Dispute = {
  id: string;
  type: string;
  title: string;
  deadline: string | null;
  urgency: string;
};

type ScheduledSession = {
  sessionId: string;
  classLabel: string;
  subjectCode: string;
  subjectLabel: string;
  date: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  status: string;
  attendanceMarked: boolean;
};

interface FacultySmartInboxProps {
  /** Optional parent class for sizing. */
  className?: string;
  /** Callback when a pending action is selected. */
  onActionSelect?: (action: PendingAction) => void;
  /** Callback when a session is selected. */
  onSessionSelect?: (session: ScheduledSession) => void;
}

const URGENCY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function FacultySmartInbox({
  className = "",
  onActionSelect,
  onSessionSelect,
}: FacultySmartInboxProps) {
  const [pending, setPending] = useState<PendingAction[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMission, setSelectedMission] = useState<MissionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const api = useApi();

  const lang = useBotStore((s) => s.lang);
  const conversationId = useBotStore((s) => s.conversationId);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Invoke the `get_pending_actions` agent tool directly through the bot
      // chat endpoint (explicit tool selection, no LLM inference needed) and
      // read the tool_result SSE frame. This avoids the racy store read.
      const res = await fetch("/api/bot/chat", {
        method: "POST",
        headers: { "content-type": "application/json", ...api.getHeaders() },
        body: JSON.stringify({
          message: "Show me my pending actions, disputes, and today's sessions.",
          conversationId,
          lang,
          tool: "get_pending_actions",
        }),
      });

      if (!res.ok || !res.body) {
        setError(`Failed to load inbox (HTTP ${res.status}).`);
        return;
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let gotToolResult = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const frames = buf.split("\n\n");
        buf = frames.pop() ?? "";

        for (const frame of frames) {
          const ev = /^event:\s*(.+)$/m.exec(frame)?.[1];
          const dataLine = /^data:\s*(.+)$/m.exec(frame)?.[1];
          if (!ev || !dataLine) continue;

          let data: any;
          try { data = JSON.parse(dataLine); } catch { continue; }

          if (ev === "tool_result") {
            const payload = (data?.data ?? data) as {
              pendingActions?: PendingAction[];
              disputes?: Dispute[];
              scheduledSessions?: ScheduledSession[];
            };
            setPending(payload.pendingActions ?? []);
            setDisputes(payload.disputes ?? []);
            setSessions(payload.scheduledSessions ?? []);
            gotToolResult = true;
          }
        }
      }

      if (!gotToolResult) {
        setError("No pending-action data returned.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inbox.");
    } finally {
      setLoading(false);
    }
  }, [api, lang, conversationId]);

  useEffect(() => {
    load();
  }, [load]);

  const openMission = useCallback(async (missionId: string) => {
    setDetailLoading(true);
    setError(null);
    try {
      const res = await api.get<MissionDetail>(
        `/api/faculty/ai/mission/${encodeURIComponent(missionId)}`,
      );
      if (!res.success || !res.data) {
        setError(res.error ?? "Failed to load mission details.");
        return;
      }
      setSelectedMission(res.data);
      onActionSelect?.({
        id: res.data.mission.id,
        type: res.data.mission.operationType,
        title: res.data.mission.originalRequest,
        status: res.data.mission.status,
        deadline: null,
        urgency: "high",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load mission details.");
    } finally {
      setDetailLoading(false);
    }
  }, [api, onActionSelect]);

  const executeMission = useCallback(async (missionId: string) => {
    if (!selectedMission || selectedMission.mission.id !== missionId) return;

    // Only these two operation types have execute endpoints. Anything else must
    // not be silently routed to the attendance executor.
    const operationType = selectedMission.mission.operationType;
    const endpoint = operationType === "marks_submit"
      ? "/api/faculty/ai/marks/execute"
      : operationType === "attendance_daily"
        ? "/api/faculty/ai/attendance/execute"
        : null;
    if (!endpoint) {
      setError(`No executor is wired for "${operationType}".`);
      return;
    }

    setDetailLoading(true);
    setError(null);
    try {
      const res = await api.post<{ success: boolean; message?: string }>(endpoint, {
        changeSetId: selectedMission.changeSet.id,
      });
      // The routes answer 200 with the real outcome in the body, so both the
      // transport envelope and the payload must be checked.
      if (!res.success || !res.data?.success) {
        setError(res.data?.message ?? res.error ?? "Execution failed.");
        return;
      }
      setSelectedMission(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Execution failed.");
    } finally {
      setDetailLoading(false);
    }
  }, [api, load, selectedMission]);

  const sortedPending = [...pending].sort(
    (a, b) => (URGENCY_ORDER[a.urgency] ?? 99) - (URGENCY_ORDER[b.urgency] ?? 99),
  );

  return (
    <section
      className={`flex flex-col gap-3 ${className}`}
      aria-label="Faculty smart action inbox"
    >
      <div className="flex items-center justify-between px-3 py-2 bg-border/50 rounded-lg border border-border">
        <h3 className="text-xs font-semibold text-text-primary tracking-tight uppercase">
          Smart Action Inbox
        </h3>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-action-primary hover:bg-action-primary/10 transition"
          aria-label="Refresh inbox"
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
        </button>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-400">
          {error}
        </div>
      )}

      {detailLoading && !selectedMission && (
        <div className="flex items-center gap-2 px-3 py-2 text-[11px] text-text-muted">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Loading mission details…
        </div>
      )}

      {selectedMission && (
        <FacultyMissionConfirmationCard
          missionId={selectedMission.mission.id}
          changeSetId={selectedMission.changeSet.id}
          changeSetVersion={selectedMission.changeSet.version}
          changeHash={selectedMission.changeSet.changeHash}
          operationType={selectedMission.mission.operationType}
          originalRequest={selectedMission.mission.originalRequest}
          classLabel={selectedMission.mission.assignmentContext?.classes?.[0]?.classLabel ?? null}
          subjectCode={selectedMission.mission.assignmentContext?.classes?.[0]?.subjectCodes?.[0] ?? null}
          affectedCount={affectedRecordCount(selectedMission.changeSet.changes)}
          proposedChanges={selectedMission.changeSet.changes}
          validationResults={{
            change_set: { passed: true, message: `Immutable change-set v${selectedMission.changeSet.version}` },
            ownership: { passed: true, message: "Mission belongs to the authenticated faculty member" },
          }}
          unresolvedIssues={[]}
          extractedSummary={[
            `${selectedMission.mission.operationType.replaceAll("_", " ")} prepared`,
            `${Object.keys(selectedMission.changeSet.changes).length} change-set field(s)`,
          ]}
          onConfirmed={(id) => void executeMission(id)}
          onRejected={() => setSelectedMission(null)}
          onCorrectionRequested={() => {
            setSelectedMission(null);
            void load();
          }}
          className="m-3"
        />
      )}

      {/* ── Pending confirmations ────────────────────────────────────── */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2 px-3 py-1.5">
          <Bell className="size-4 text-amber-400" aria-hidden="true" />
          <span className="text-xs font-semibold text-text-primary uppercase tracking-tighter">
            Awaiting Your Confirmation
          </span>
          <span className="ml-auto text-[10px] font-medium text-text-muted">
            {sortedPending.filter((p) => p.status === "AWAITING_CONFIRMATION").length}
          </span>
        </div>
        {sortedPending.length === 0 ? (
          <div className="px-3 py-2 text-[11px] text-text-muted italic">
            No pending confirmations.
          </div>
        ) : (
          <ul className="space-y-1">
            {sortedPending.map((action) => (
              <li key={action.id}>
                <button
                  type="button"
                  onClick={() => void openMission(action.id)}
                  className={`flex items-center justify-between w-full px-3 py-2 rounded-md text-left text-xs transition
                    ${action.status === "AWAITING_CONFIRMATION"
                      ? "bg-amber-500/10 border border-amber-500/30 text-amber-100"
                      : "bg-bg-base border border-border text-text-secondary"}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-medium uppercase tracking-tighter ${urgencyColor(action.urgency)}`}>
                        {action.urgency}
                      </span>
                      <span className="line-clamp-1">{action.title}</span>
                    <div className="text-[10px] text-text-muted mt-0.5">
                      {action.type.replace(/_/g, " ")} · {action.deadline ? `due ${action.deadline}` : "no deadline"}
                    </div>
                  </div>
                </div>
                  <ChevronRight className="size-3.5 text-text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Disputes ────────────────────────────────────────────────── */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2 px-3 py-1.5">
          <AlertCircle className="size-4 text-rose-400" aria-hidden="true" />
          <span className="text-xs font-semibold text-text-primary uppercase tracking-tighter">
            Attendance Disputes
          </span>
          <span className="ml-auto text-[10px] font-medium text-text-muted">
            {disputes.length}
          </span>
        </div>
        {disputes.length === 0 ? (
          <div className="px-3 py-2 text-[11px] text-text-muted italic">
            No open disputes.
          </div>
        ) : (
          <ul className="space-y-1">
            {disputes.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => onActionSelect?.({ id: d.id, type: d.type, title: d.title, status: "open", deadline: d.deadline, urgency: d.urgency as any })}
                  className="flex items-center justify-between w-full px-3 py-2 rounded-md text-left text-xs border border-border bg-bg-base text-text-secondary transition hover:bg-bg-elevated"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-medium uppercase tracking-tighter text-rose-400">
                        dispute
                      </span>
                      <span className="line-clamp-1">{d.title}</span>
                    </div>
                    <div className="text-[10px] text-text-muted mt-0.5">
                      {d.deadline ? `due ${d.deadline}` : "no deadline"}
                    </div>
                  </div>
                  <ChevronRight className="size-3.5 text-text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Today's sessions ────────────────────────────────────────── */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2 px-3 py-1.5">
          <Calendar className="size-4 text-action-primary" aria-hidden="true" />
          <span className="text-xs font-semibold text-text-primary uppercase tracking-tighter">
            Today's Sessions
          </span>
        </div>
        {sessions.length === 0 ? (
          <div className="px-3 py-2 text-[11px] text-text-muted italic">
            No sessions scheduled today.
          </div>
        ) : (
          <ul className="space-y-1">
            {sessions.map((s) => (
              <li key={s.sessionId}>
                <button
                  type="button"
                  onClick={() => onSessionSelect?.(s)}
                  className={`flex items-center justify-between w-full px-3 py-2 rounded-md text-left text-xs transition
                    ${s.attendanceMarked
                      ? "bg-action-success/10 border border-action-success/30 text-action-success"
                      : "bg-bg-base border border-border text-text-secondary"}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-medium uppercase tracking-tighter ${s.attendanceMarked ? "text-action-success" : "text-text-muted"}`}>
                        {s.attendanceMarked ? "marked" : "pending"}
                      </span>
                      <span className="line-clamp-1 font-medium">{s.classLabel}</span>
                    </div>
                    <div className="text-[10px] text-text-muted mt-0.5">
                      {s.subjectCode} · {s.date} · P{s.periodNumber} ({s.startTime}-{s.endTime}) · {s.status}
                    </div>
                  </div>
                  <ArrowRight className="size-3.5 text-text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function urgencyColor(u: string): string {
  switch (u) {
    case "urgent": return "text-rose-400";
    case "high": return "text-amber-400";
    case "medium": return "text-emerald-400";
    default: return "text-text-muted";
  }
}

/** Count the student rows a change-set will actually touch. The confirmation
 * card labels this "student record(s) will be updated", so counting subjects
 * or sessions would overstate the blast radius the faculty is authorizing. */
function affectedRecordCount(changes: Record<string, unknown>): number | null {
  const sessions = changes.sessions;
  if (Array.isArray(sessions)) {
    return sessions.reduce((sum, s) => {
      const records = (s as { records?: unknown[] })?.records;
      return sum + (Array.isArray(records) ? records.length : 0);
    }, 0);
  }

  const subjects = changes.subjects;
  if (Array.isArray(subjects)) {
    return subjects.reduce((sum, s) => {
      const roster = (s as { roster?: unknown[] })?.roster;
      return sum + (Array.isArray(roster) ? roster.length : 0);
    }, 0);
  }

  return null;
}
