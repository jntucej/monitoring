"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type {
  Evidence,
  Mission,
  MissionState,
  RuntimeEvent,
} from "@/lib/cejos/contracts";
import {
  MISSION_ACTIONS,
  MISSION_STATE_LABELS,
  canTransition,
} from "@/lib/cejos/mission-states";
import { stateBadge } from "@/components/cejos/workspaces/MissionsWorkspace";
import {
  CejosSpinner,
  ErrorNotice,
  MockNotice,
} from "@/components/cejos/common/Feedback";

const toneClass: Record<string, string> = {
  default: "bg-surface-2 border-border text-foreground/80 hover:border-border-hover",
  warning: "bg-amber/10 border-amber/20 text-amber hover:bg-amber/20",
  danger: "bg-rose/10 border-rose/20 text-rose hover:bg-rose/20",
  success: "bg-emerald/10 border-emerald/20 text-emerald hover:bg-emerald/20",
};

export default function MissionDetailWorkspace({ missionId }: { missionId: string }) {
  const [mission, setMission] = useState<Mission | null>(null);
  const [events, setEvents] = useState<RuntimeEvent[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [evidenceNotice, setEvidenceNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const [m, ev, evid] = await Promise.allSettled([
        cejosAdapter.getMission(missionId),
        cejosAdapter.listMissionEvents(missionId),
        cejosAdapter.listEvidence(missionId),
      ]);
      if (m.status === "rejected") throw m.reason;
      setMission(m.value);
      if (ev.status === "fulfilled") setEvents(ev.value);
      else setEvents([]);
      if (evid.status === "fulfilled") {
        setEvidence(evid.value);
        setEvidenceNotice(null);
      } else {
        setEvidence([]);
        setEvidenceNotice(
          evid.reason instanceof Error
            ? evid.reason.message
            : "Evidence is not available."
        );
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [missionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const transition = async (to: MissionState) => {
    if (!mission || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await cejosAdapter.transitionMission(mission.id, to);
      setMission(updated);
      const eventsResult = await cejosAdapter.listMissionEvents(mission.id).catch(() => []);
      setEvents(eventsResult);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Transition failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mb-4 flex items-center gap-2">
        <Link
          href="/sysadmin/cejos/missions"
          className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Missions
        </Link>
        <button
          onClick={() => void load()}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted hover:text-foreground"
        >
          <RefreshCw className="size-3" />
          Refresh
        </button>
      </div>

      {cejosAdapter.mode === "mock" && (
        <MockNotice>
          Lifecycle transitions are enforced locally against the Rust state-machine mirror.
        </MockNotice>
      )}

      {loading ? (
        <CejosSpinner label="Loading mission…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : !mission ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-xs text-muted">
          Mission not found.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-muted">{mission.id}</p>
                <h1 className="mt-1 text-lg font-bold text-foreground">
                  {mission.objective}
                </h1>
                <p className="mt-1 text-[11px] text-muted">
                  {mission.missionType} · initiated by {mission.initiator}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  stateBadge[mission.state] ?? "bg-surface-2 text-muted"
                }`}
              >
                {MISSION_STATE_LABELS[mission.state]}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[9px] text-muted uppercase tracking-wider">Verification</p>
                <p className="mt-1 text-foreground/80">{mission.verification.replace(/_/g, " ")}</p>
              </div>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[9px] text-muted uppercase tracking-wider">Workers</p>
                <p className="mt-1 font-mono text-foreground/80">{mission.workerTaskIds.length}</p>
              </div>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[9px] text-muted uppercase tracking-wider">Created</p>
                <p className="mt-1 font-mono text-foreground/80">
                  {new Date(mission.createdAt).toLocaleString("en")}
                </p>
              </div>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-[9px] text-muted uppercase tracking-wider">Updated</p>
                <p className="mt-1 font-mono text-foreground/80">
                  {new Date(mission.updatedAt).toLocaleString("en")}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[10px] font-medium text-muted uppercase tracking-wider">
                Lifecycle Actions
              </p>
              <div className="flex flex-wrap gap-2">
                {MISSION_ACTIONS.filter((action) =>
                  canTransition(mission.state, action.to)
                ).map((action) => (
                  <button
                    key={action.id}
                    disabled={busy}
                    onClick={() => void transition(action.to)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${toneClass[action.tone]}`}
                  >
                    {busy ? "…" : action.label}
                  </button>
                ))}
                {MISSION_ACTIONS.every(
                  (action) => !canTransition(mission.state, action.to)
                ) && (
                  <p className="text-xs text-muted">
                    No operator actions available from {MISSION_STATE_LABELS[mission.state]}.
                  </p>
                )}
              </div>
              {mission.state === "validating" && (
                <button
                  onClick={() => void transition("completed")}
                  className="mt-2 rounded-md border border-emerald/20 bg-emerald/10 px-3 py-1.5 text-xs font-medium text-emerald hover:bg-emerald/20"
                >
                  Mark Completed
                </button>
              )}
              {actionError && (
                <p className="mt-2 text-xs text-rose">{actionError}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-3 text-sm font-semibold text-foreground">
                Events ({events.length})
              </h2>
              {events.length === 0 ? (
                <p className="text-xs text-muted">No events recorded for this mission.</p>
              ) : (
                <ol className="space-y-2">
                  {events.map((event) => (
                    <li
                      key={event.id}
                      className="rounded-lg bg-background border border-border p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-foreground/80">
                          {event.type}
                        </span>
                        <span className="text-[9px] text-muted font-mono">
                          {new Date(event.occurredAt).toLocaleTimeString("en")}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-muted">
                        producer: {event.producer}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-3 text-sm font-semibold text-foreground">
                Evidence ({evidence.length})
              </h2>
              {evidenceNotice ? (
                <p className="rounded-lg border border-amber/20 bg-amber/5 p-3 text-xs text-amber">
                  {evidenceNotice}
                </p>
              ) : evidence.length === 0 ? (
                <p className="text-xs text-muted">No evidence has been recorded yet.</p>
              ) : (
                <ul className="space-y-2">
                  {evidence.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg bg-background border border-border p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-foreground/80">
                          {item.description}
                        </span>
                        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[9px] text-muted">
                          {item.verification.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-muted">
                        {item.evidenceType} · {item.source}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
