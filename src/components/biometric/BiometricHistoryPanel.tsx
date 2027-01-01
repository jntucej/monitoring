"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BiometricControllerCommand } from "@/lib/biometric/contracts/types";
import { biometricApi, formatWhen, statusTone } from "./api";
import type { BiometricEventRow } from "./BiometricLivePanel";

export function BiometricHistoryPanel() {
  const [events, setEvents] = useState<BiometricEventRow[]>([]);
  const [commands, setCommands] = useState<BiometricControllerCommand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [eventData, commandData] = await Promise.all([
        biometricApi<{ events: BiometricEventRow[] }>("/api/biometric/events?limit=100"),
        biometricApi<{ commands: BiometricControllerCommand[] }>("/api/biometric/commands?limit=100"),
      ]);
      setEvents(eventData.events);
      setCommands(commandData.commands);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load biometric history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Event &amp; decision history</h2>
          <p className="text-xs text-text-muted">
            Append-only server history. Decisions are produced only by server-side policy; commands track controller
            state without claiming physical proof.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-text-primary">Events</h3>
        {loading ? (
          <p className="text-sm text-text-muted">Loading history…</p>
        ) : events.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
            No biometric events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-bg-elevated text-xs uppercase text-text-muted">
                <tr>
                  <th className="p-3">Event</th>
                  <th className="p-3">Device / gate</th>
                  <th className="p-3">Verification</th>
                  <th className="p-3">Decision</th>
                  <th className="p-3">Captured</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((event) => (
                  <tr key={event.event_id}>
                    <td className="p-3">
                      <p className="font-mono text-xs text-text-primary">{event.event_id}</p>
                      <p className="text-[11px] text-text-muted">ref {event.vendor_event_reference}</p>
                    </td>
                    <td className="p-3 text-xs text-text-muted">
                      <p className="font-mono">{event.device_code ?? event.device_id}</p>
                      <p className="font-mono">{event.gate_code ?? event.gate_id}</p>
                    </td>
                    <td className="p-3 text-xs text-text-muted">
                      <p>{event.event_type} · {event.verification_result ?? "n/a"}</p>
                      <p>
                        {event.credential_type ?? "no credential"} ·{" "}
                        {event.confidence !== null ? event.confidence.toFixed(2) : "—"} ·{" "}
                        {event.direction ?? "—"}
                      </p>
                    </td>
                    <td className="p-3">
                      {event.decision ? (
                        <>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(event.decision.outcome)}`}>
                            {event.decision.outcome}
                          </span>
                          <p className="mt-1 font-mono text-[11px] text-text-muted">{event.decision.reason_code}</p>
                        </>
                      ) : (
                        <span className="text-xs text-text-muted">—</span>
                      )}
                    </td>
                    <td className="p-3 text-xs text-text-muted">{formatWhen(event.captured_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-text-primary">Controller commands</h3>
        {commands.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
            No controller commands queued yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-bg-elevated text-xs uppercase text-text-muted">
                <tr>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Physical proof</th>
                  <th className="p-3">Attempts</th>
                  <th className="p-3">Requested</th>
                  <th className="p-3">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {commands.map((command) => (
                  <tr key={command.id}>
                    <td className="p-3 font-mono text-xs text-text-primary">{command.command_type}</td>
                    <td className="p-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(command.status)}`}>
                        {command.status}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-text-muted">{command.physical_proof ? "Recorded" : "None"}</td>
                    <td className="p-3 font-mono text-xs text-text-muted">{command.attempt_count}</td>
                    <td className="p-3 text-xs text-text-muted">{formatWhen(command.requested_at)}</td>
                    <td className="p-3 text-xs text-text-muted">
                      {command.error_code ? `${command.error_code}${command.error_message ? ` — ${command.error_message}` : ""}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
