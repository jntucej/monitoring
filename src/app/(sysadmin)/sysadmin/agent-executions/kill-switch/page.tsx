"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function Page() {
  const [data, setData] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/sysadmin/agent-executions/kill-switch", { headers: getAuthHeaders(), cache: "no-store" });
        if (res.ok) {
          const body = await res.json();
          setData(body);
        } else {
          setError(`HTTP ${res.status}`);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Sysadmin / Agent executions / Kill switch" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      {!loading && !error && !!data && (
        <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">
          {JSON.stringify(data as any, null, 2)}
        </pre>
      )}
    </div>
  );
}
