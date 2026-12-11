"use client";
import { useEffect, useState } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

export default function Page() {
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/presence/matrix", { headers: getAuthHeaders() });
        const body = await res.json().catch(() => ({}));
        if (!cancelled) setData(body?.data ?? body);
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "load failed"); }
    })();
    return () => { cancelled = true; };
  }, []);
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        contextLabel="Executive Movement & Presence Rollup"
        purpose="Institutional movement and presence rollup"
        why="Executive view across all five candidate groups."
        statusSummary="Quorum/StepUp-guarded policy overrides."
      />
      {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-3 text-sm">{error}</div>}
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <pre className="overflow-x-auto text-xs">{data ? JSON.stringify(data, null, 2) : "Loading…"}</pre>
      </section>
    </div>
  );
}
