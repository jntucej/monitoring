"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  BiometricDeviceHealth,
  BiometricEvent,
  BiometricStreamEvent,
} from "@/lib/biometric/contracts/types";
import { biometricApi, formatWhen, statusTone } from "./api";
import { useBiometricLiveStream } from "./useBiometricLiveStream";

interface EventDecisionSummary {
  id: string;
  outcome: string;
  reason_code: string;
  reason_detail?: string | null;
  decided_at?: string | null;
}

export type BiometricEventRow = BiometricEvent & {
  decision?: EventDecisionSummary | null;
};

export function BiometricLivePanel() {
  const { state, status, manualReconnect } = useBiometricLiveStream();
  const [snapshot, setSnapshot] = useState<BiometricEventRow[]>([]);
  const [healthSnapshot, setHealthSnapshot] = useState<BiometricDeviceHealth[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const [eventsData, healthData] = await Promise.all([
        biometricApi<{ events: BiometricEventRow[] }>("/api/biometric/events?limit=50"),
        biometricApi<{ health: BiometricDeviceHealth[] }>("/api/biometric/health?limit=50"),
      ]);
      setSnapshot(eventsData.events);
      setHealthSnapshot(healthData.health);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load live snapshot");
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
    const timer = setInterval(() => void loadSnapshot(), 30_000);
    return () => clearInterval(timer);
  }, [loadSnapshot]);

  // Merge durable snapshot rows with live frames, newest first, deduped by event_id.
  const mergedEvents = useMemo(() => {
    const byId = new Map<string, { event: BiometricEvent; decision: EventDecisionSummary | null; streamId: number }>();
    for (const row of snapshot) {
      byId.set(row.event_id, { event: row, decision: row.decision ?? null, streamId: 0 });
    }
    for (const live of state.events) {
      byId.set(live.event_id, {
        event: live.event,
        decision: live.decision
          ? {
              id: live.decision.id,
              outcome: live.decision.outcome,
              reason_code: live.decision.reason_code,
              reason_detail: live.decision.reason_detail,
              decided_at: live.decision.decided_at,
            }
          : byId.get(live.event_id)?.decision ?? null,
        streamId: live.id,
      });
    }
    return [...byId.values()]
      .sort((a, b) => {
        if (a.streamId !== b.streamId) return b.streamId - a.streamId;
        return new Date(b.event.received_at).getTime() - new Date(a.event.received_at).getTime();
      })
      .slice(0, 100);
  }, [snapshot, state.events]);

  const healthByDevice = useMemo(() => {
    const map = new Map<string, { deviceCode: string; status: string; queueDepth: number | null; reportedAt: string }>();
    for (const row of healthSnapshot) {
      map.set(row.device_id, {
        deviceCode: row.device_code ?? row.device_id,
        status: row.status,
        queueDepth: row.queue_depth,
        reportedAt: row.reported_at,
      });
    }
    for (const ping of Object.values(state.health)) {
      map.set(ping.device_id, {
        deviceCode: ping.device_code ?? ping.device_id,
        status: ping.status,
        queueDepth: ping.queue_depth,
        reportedAt: ping.reported_at,
      });
    }
    return map;
  }, [healthSnapshot, state.health]);

  const liveCommands = useMemo(
    () => Object.values(state.commands).sort((a, b) => new Date(b.requested_at).getTime() - new Date(a.requested_at).getTime()),
    [state.commands],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Biometric live monitor</h2>
          <p className="text-xs text-text-muted">
            Dedicated SSE stream (<code>/api/biometric/stream</code>). Reconnects with Last-Event-ID; duplicate and
            out-of-order frames are dropped client-side. Durable history is stored server-side.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
              status === "connected"
                ? "bg-action-primary/10 text-action-primary"
                : "bg-action-warning/10 text-action-warning"
            }`}
          >
            {status === "connected" ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {status}
          </span>
          <Button variant="secondary" size="sm" onClick={manualReconnect}>
            Reconnect
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void loadSnapshot()}>
            <RefreshCw className="h-3.5 w-3.5" /> Snapshot
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      <div className="grid gap-2 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-text-muted">Last event id</p>
          <p className="mt-1 font-mono text-base text-text-primary">{state.lastEventId}</p>
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-text-muted">Frames applied</p>
          <p className="mt-1 font-mono text-base text-text-primary">{state.framesApplied}</p>
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-text-muted">Duplicates suppressed</p>
          <p className="mt-1 font-mono text-base text-text-primary">{state.duplicatesIgnored}</p>
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <p className="text-text-muted">Resubscribe baseline</p>
          <p className="mt-1 font-mono text-base text-text-primary">{state.resubscribeBaseline ?? "—"}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-2">
          <h3 className="text-sm font-semibold text-text-primary">Live event feed</h3>
          {mergedEvents.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
              No biometric events yet.
            </div>
          ) : (
            <div className="max-h-[520px] divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {mergedEvents.map(({ event, decision, streamId }) => (
                <div key={event.event_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-text-muted">{event.event_id}</span>
                      {streamId > 0 && (
                        <span className="rounded-full bg-action-info/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-action-info">
                          live
                        </span>
                      )}
                      <span className="text-xs text-text-muted">
                        {event.device_code ?? event.device_id} · {event.gate_code ?? event.gate_id}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-text-muted">
                      {event.event_type} · {event.verification_result ?? "n/a"} ·{" "}
                      {event.confidence !== null ? `conf ${event.confidence.toFixed(2)}` : "no confidence"} ·{" "}
                      {formatWhen(event.captured_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {decision ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(decision.outcome)}`}
                        title={decision.reason_detail ?? undefined}
                      >
                        {decision.outcome} · {decision.reason_code}
                      </span>
                    ) : (
                      <span className="text-xs text-text-muted">no decision yet</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-text-primary">Device health</h3>
            {healthByDevice.size === 0 ? (
              <p className="text-xs text-text-muted">No heartbeat data.</p>
            ) : (
              <div className="space-y-2">
                {[...healthByDevice.entries()].map(([deviceId, info]) => (
                  <div key={deviceId} className="flex items-center justify-between rounded-lg border border-border bg-bg-surface p-3 text-xs">
                    <div>
                      <p className="font-mono text-text-primary">{info.deviceCode}</p>
                      <p className="text-text-muted">{formatWhen(info.reportedAt)}</p>
                    </div>
                    <div className="text-right">
                      <span className={`rounded-full px-2 py-0.5 font-medium ${statusTone(info.status)}`}>
                        {info.status}
                      </span>
                      {info.queueDepth !== null && (
                        <p className="mt-1 font-mono text-text-muted">queue {info.queueDepth}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-text-primary">Live command updates</h3>
            {liveCommands.length === 0 ? (
              <p className="text-xs text-text-muted">No command frames in this session.</p>
            ) : (
              <div className="space-y-2">
                {liveCommands.slice(0, 12).map((command) => (
                  <div key={command.id} className="rounded-lg border border-border bg-bg-surface p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-text-primary">{command.command_type}</span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ${statusTone(command.status)}`}>
                        {command.status}
                      </span>
                    </div>
                    <p className="mt-1 text-text-muted">physical proof: {String(command.physical_proof)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export type { BiometricStreamEvent };
