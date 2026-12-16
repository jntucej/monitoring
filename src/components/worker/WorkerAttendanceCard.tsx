"use client";

import { useCallback, useEffect, useState } from "react";

interface AssignmentRow {
  id: string;
  worker_type_label: string | null;
  worker_type_code: string;
  block_id: string | null;
  location_kind?: string | null;
  occupant_type?: string | null;
  shift_name: string;
  starts_at: string;
  ends_at: string;
}

interface AttendanceLog {
  id: string;
  direction: "IN" | "OUT";
  block_id: string | null;
  logged_at: string;
  notes: string | null;
}

export function WorkerAttendanceCard() {
  const [assignment, setAssignment] = useState<AssignmentRow | null>(null);
  const [currentState, setCurrentState] = useState<"IN" | "OUT">("OUT");
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/workers/assignments")
      .then((r) => r.json())
      .then((j) => setAssignment(j?.data?.assignments?.[0] ?? null))
      .catch(() => {});
    fetch("/api/workers/attendance")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.current_state) setCurrentState(j.data.current_state);
        setLogs(j?.data?.logs ?? []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function clock(direction: "IN" | "OUT" | "PING") {
    setBusy(true);
    try {
      let coords: { lat?: number; lng?: number } = {};
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 4000 },
          );
        });
      }
      await fetch("/api/workers/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction, ...coords }),
      });
      load();
    } finally {
      setBusy(false);
    }
  }

  async function clearPings() {
    setBusy(true);
    try {
      await fetch("/api/workers/attendance", { method: "DELETE" });
      load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-border pt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-text-primary">
            My Assignment &amp; In/Out Logs
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            {assignment
              ? `${assignment.worker_type_label ?? assignment.worker_type_code} • Place: ${assignment.block_id ?? "Campus"}${assignment.occupant_type ? ` (${assignment.occupant_type})` : ""} • ${assignment.shift_name} (${assignment.starts_at.slice(0, 5)}–${assignment.ends_at.slice(0, 5)})`
              : "No block assignment yet — contact Admin / Supervisor"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex min-h-8 items-center rounded-full border px-2.5 text-xs font-semibold uppercase ${
              currentState === "IN"
                ? "border-action-success/25 bg-action-success/10 text-action-success"
                : "border-border bg-bg-elevated text-text-muted"
            }`}
          >
            Status: {currentState}
          </span>
          <button
            type="button"
            disabled={busy || currentState === "IN"}
            onClick={() => clock("IN")}
            className="inline-flex min-h-11 items-center rounded-lg bg-action-primary px-3 text-xs font-semibold text-white hover:bg-action-primary-hover disabled:opacity-40"
          >
            Clock IN
          </button>
          {currentState === "IN" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => clock("PING")}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-semibold text-text-primary hover:bg-bg-elevated disabled:opacity-40"
            >
              Ping Location
            </button>
          )}
          <button
            type="button"
            disabled={busy || currentState === "OUT"}
            onClick={() => clock("OUT")}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-semibold text-text-primary hover:bg-bg-elevated disabled:opacity-40"
          >
            Clock OUT
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={clearPings}
            className="inline-flex min-h-11 items-center px-2 text-xs text-text-muted underline disabled:opacity-40"
          >
            Clear Pings
          </button>
        </div>
      </div>

      <div className="divide-y divide-border">
        {logs.length === 0 ? (
          <div className="py-2 text-xs text-text-muted">No in/out logs recorded yet.</div>
        ) : (
          logs.slice(0, 15).map((l) => (
            <div key={l.id} className="flex flex-col gap-1 py-2 text-xs text-text-primary sm:flex-row sm:items-center sm:justify-between">
              <span>
                <strong>{l.direction}</strong> • {l.block_id ?? "Campus"}
                {l.notes ? ` — ${l.notes}` : ""}
              </span>
              <span className="text-text-muted">{new Date(l.logged_at).toLocaleString()}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
