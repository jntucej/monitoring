"use client";

/**
 * MovementHistoryPanel — gate in/out history for any user (student, staff,
 * visitor). Data: GET /api/principal/users/[id]/movements.
 *
 * - No date → last 30 days of history (newest first, capped 500).
 * - Date picked → that day's punch-in / punch-out records only.
 * - Summary strip: total events, first IN, last OUT, current in/out state.
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, CalendarDays, Clock, Loader2, RefreshCw } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

interface Movement {
  id: string;
  direction: string;
  reason: string | null;
  gate: string | null;
  operator: string | null;
  timestamp: string;
  corrected: boolean;
}

interface MovementResponse {
  person: { name: string; role: string | null; status: string };
  date: string;
  movements: Movement[];
  summary: {
    total: number;
    firstIn: string | null;
    lastOut: string | null;
    currentStatus: string | null;
  };
}

function fmtTs(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DirChip({ direction }: { direction: string }) {
  const isIn = direction.toUpperCase() === "IN";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
        isIn ? "bg-emerald-500/15 text-emerald-700" : "bg-rose-500/15 text-rose-700"
      }`}
    >
      {isIn ? <ArrowDownToLine className="h-3 w-3" /> : <ArrowUpFromLine className="h-3 w-3" />}
      {isIn ? "IN" : "OUT"}
    </span>
  );
}

export function MovementHistoryPanel({ userId }: { userId: string }) {
  const [data, setData] = useState<MovementResponse | null>(null);
  const [date, setDate] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = date ? `?date=${date}` : "";
      const res = await fetch(
        `/api/principal/users/${encodeURIComponent(userId)}/movements${qs}`,
        { headers: { ...getAuthHeaders() } },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error?.message ?? `HTTP ${res.status}`);
        setData(null);
      } else {
        setData((json?.data ?? json) as MovementResponse);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }, [userId, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const s = data?.summary;

  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Clock className="h-4 w-4 text-indigo-600" />
          Movement History
        </h2>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-bg-base px-2 py-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-text-muted" />
            <input
              type="date"
              value={date}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-xs text-text-primary outline-none"
              aria-label="Pick a date to see that day's in/out records"
            />
          </div>
          {date && (
            <button
              type="button"
              onClick={() => setDate("")}
              className="rounded-lg border border-border px-2 py-1.5 text-[10px] font-medium text-text-muted hover:text-text-primary"
            >
              Last 30 days
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh movement history"
            className="rounded-lg border border-border p-1.5 text-text-muted hover:text-text-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Summary strip */}
      {!loading && data && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg bg-bg-elevated px-3 py-2">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">Events</p>
            <p className="text-sm font-semibold text-text-primary">
              {s?.total ?? 0}
              <span className="ml-1 text-[10px] font-normal text-text-muted">
                {date ? "that day" : "last 30 days"}
              </span>
            </p>
          </div>
          <div className="rounded-lg bg-bg-elevated px-3 py-2">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">First IN</p>
            <p className="text-xs font-medium text-emerald-700">{fmtTs(s?.firstIn ?? null)}</p>
          </div>
          <div className="rounded-lg bg-bg-elevated px-3 py-2">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">Last OUT</p>
            <p className="text-xs font-medium text-rose-700">{fmtTs(s?.lastOut ?? null)}</p>
          </div>
          <div className="rounded-lg bg-bg-elevated px-3 py-2">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">Current</p>
            <p className="text-xs font-medium">
              {s?.currentStatus ? (
                <span className={s.currentStatus === "IN" ? "text-emerald-700" : "text-rose-700"}>
                  {s.currentStatus === "IN" ? "Inside campus" : "Outside / checked out"}
                </span>
              ) : (
                <span className="text-text-muted">No record</span>
              )}
            </p>
          </div>
        </div>
      )}

      {loading && (
        <p className="flex items-center gap-2 text-xs text-text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </p>
      )}

      {error && (
        <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600">{error}</p>
      )}

      {!loading && !error && data && (
        data.movements.length > 0 ? (
          <ul className="max-h-72 space-y-1.5 overflow-y-auto">
            {data.movements.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-bg-elevated px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <DirChip direction={m.direction} />
                  <span className="truncate text-text-primary">{m.gate ?? "Gate"}</span>
                  {m.reason && <span className="truncate text-[10px] text-text-muted">{m.reason}</span>}
                  {m.corrected && (
                    <span className="rounded bg-amber-500/15 px-1 text-[9px] font-semibold text-amber-600">
                      CORRECTED
                    </span>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-medium text-text-secondary">{fmtTs(m.timestamp)}</p>
                  {m.operator && <p className="text-[10px] text-text-muted">by {m.operator}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-text-muted">
            {date ? "No in/out records for the selected date." : "No gate movements recorded in the last 30 days."}
          </p>
        )
      )}
    </section>
  );
}
