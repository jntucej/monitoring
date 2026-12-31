"use client";

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function AdminAnalyticsPage() {
  const [campus, setCampus] = useState<unknown>(null);
  const [predictions, setPredictions] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [r1, r2] = await Promise.all([
          fetch("/api/analytics/campus", { headers: getAuthHeaders() }),
          fetch("/api/analytics/predictions/history", { headers: getAuthHeaders() }),
        ]);
        if (r1.ok) setCampus(await r1.json());
        if (r2.ok) setPredictions(await r2.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const retrain = async () => {
    try {
      await fetch("/api/analytics/occupancy/retrain", { method: "POST", headers: getAuthHeaders() });
      alert("Retrain triggered");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Analytics Dashboard" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      <button onClick={retrain} className="rounded bg-blue-600 px-4 py-2 text-white">Retrain Occupancy Model</button>
      {!!campus && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(campus as any, null, 2)}</pre>}
      {!!predictions && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(predictions as any, null, 2)}</pre>}
    </div>
  );
}
