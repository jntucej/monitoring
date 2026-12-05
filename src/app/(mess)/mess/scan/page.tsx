"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /mess/scan — the counter's attendance station.
 *
 * One camera, one verdict screen. It reads both the current rotating
 * `MESS|...` token and the legacy static meal-token code, so the counter kept
 * working through the token migration.
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, UtensilsCrossed } from "lucide-react";
import { MessScanner } from "@/components/mess/MessScanner";
import { getAuthHeaders } from "@/lib/utils";

interface LiveCounter {
  id: string;
  name: string;
  served: number;
  capacity: number | null;
}

interface LiveData {
  session: { id: string; meal_type: string; meal_date: string };
  counters: LiveCounter[];
}

function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  const nested = b?.error as { message?: unknown } | undefined;
  if (typeof nested?.message === "string" && nested.message) return nested.message;
  return fallback;
}

export default function MessScanPage() {
  const [live, setLive] = useState<LiveData | null>(null);
  const [counterId, setCounterId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mess/live", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.data?.session) {
        const data = body.data as LiveData;
        setLive(data);
        setCounterId((prev) =>
          prev && data.counters.some((c) => c.id === prev)
            ? prev
            : (data.counters[0]?.id ?? ""),
        );
      } else {
        setLive(null);
        setError(apiMessage(body, "No active meal session"));
      }
    } catch {
      setLive(null);
      setError("Could not reach the mess service.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
      </div>
    );
  }

  const counter = live?.counters.find((c) => c.id === counterId) ?? live?.counters[0];

  if (error || !live || !counter) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-bg-elevated">
          <UtensilsCrossed className="h-6 w-6 text-text-muted" />
        </div>
        <h1 className="text-lg font-bold text-text-primary">Attendance station closed</h1>
        <p className="text-sm text-text-muted">{error ?? "No active meal session right now."}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-action-primary px-4 text-sm font-bold text-white"
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-text-primary">Mess attendance</h1>
          <p className="text-xs text-text-muted">
            <span className="font-semibold uppercase tracking-wide text-action-success">
              {live.session.meal_type}
            </span>{" "}
            · {live.session.meal_date}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">
          Counter
          <select
            value={counter.id}
            onChange={(e) => setCounterId(e.target.value)}
            className="rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm font-medium text-text-primary"
          >
            {live.counters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <MessScanner
        counterId={counter.id}
        counterName={counter.name}
        sessionId={live.session.id}
        mealType={live.session.meal_type}
        initialServed={counter.served}
        capacity={counter.capacity}
      />      <DrillDownNav links={ [
  { href: "/mess", label: "Home" },
] } />

    </div>
  );
}
