"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /mess/scan — the counter's attendance station.
 *
 * One camera, one verdict screen. It reads both the current rotating
 * `MESS|...` token and the legacy static meal-token code, so the counter kept
 * working through the token migration.
 */

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, RefreshCw, UtensilsCrossed, Share2, Check, Building2 } from "lucide-react";
import { MessScanner } from "@/components/mess/MessScanner";
import { getAuthHeaders } from "@/lib/utils";
import { categorizeHostelBlock, BLOCK_LABELS } from "@/lib/mess/block-categorization";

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

function MessScanPageInner() {
  const searchParams = useSearchParams();
  const counterParam = searchParams.get("counter") ?? "";
  const blockParam = searchParams.get("block") ?? "";
  const studentParam = searchParams.get("student") ?? "";
  const [live, setLive] = useState<LiveData | null>(null);
  const [counterId, setCounterId] = useState(counterParam);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (blockParam) qs.set("block", blockParam);
      const res = await fetch(`/api/mess/live${qs.toString() ? `?${qs.toString()}` : ""}`, {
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
  }, [blockParam]);

  useEffect(() => {
    void load();
  }, [load]);

  const counter = live?.counters.find((c) => c.id === counterId) ?? live?.counters[0];
  const [copied, setCopied] = useState(false);

  const shareLink = useCallback(() => {
    const url = `${window.location.origin}/mess/scan?counter=${encodeURIComponent(counter?.id ?? "")}`;
    if (navigator.share) {
      navigator.share({ title: "Mess scanner", url }).catch(() => {});
    } else {
      void navigator.clipboard.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }).catch(() => {});
    }
  }, [counter?.id]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
      </div>
    );
  }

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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={shareLink}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 text-xs font-semibold text-text-secondary hover:text-text"
            title="Share this scanner link with other operators"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-action-success" /> : <Share2 className="h-3.5 w-3.5" />}
            {copied ? "Link copied" : "Share"}
          </button>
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

      {blockParam && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-action-info/30 bg-action-info/10 px-3 py-2 text-xs">
          <Building2 className="h-4 w-4 text-action-info shrink-0" />
          <span className="text-text-secondary">
            Scanning for <span className="font-semibold text-text-primary">{BLOCK_LABELS[categorizeHostelBlock(blockParam)] ?? blockParam}</span>
            {studentParam ? " — expecting the shared registration link student" : ""}.
          </span>
        </div>
      )}

      <MessScanner
        counterId={counter.id}
        counterName={counter.name}
        sessionId={live.session.id}
        mealType={live.session.meal_type}
        initialServed={counter.served}
        capacity={counter.capacity}
      />
      <DrillDownNav
        title="Related pages"
        links={[
          { href: "/mess", label: "Dashboard", desc: "Block breakdown + token links" },
          { href: "/mess/meal-attendance", label: "Attendance" },
          { href: "/mess/verify-token", label: "Verify token" },
        ]}
      />
    </div>
  );
}

export default function MessScanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
        </div>
      }
    >
      <MessScanPageInner />
    </Suspense>
  );
}
