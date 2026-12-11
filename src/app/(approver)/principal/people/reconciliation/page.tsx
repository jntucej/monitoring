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
        const res = await fetch("/api/reconciliation/anomalies", { headers: getAuthHeaders() });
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
        contextLabel="Cross-Campus Integrity & Compliance"
        purpose="Cross-campus integrity and compliance workbench"
        why="Bunking, proxy, short hours, and uncovered posts campus-wide."
        statusSummary="Resolve or forward with full context."
      />
      {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-3 text-sm">{error}</div>}
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <pre className="overflow-x-auto text-xs">{data ? JSON.stringify(data, null, 2) : "Loading…"}</pre>
      </section>
    </div>
  );
}
