"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function AdminLMSIntegrationPage() {
  const [config, setConfig] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<unknown>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/integrations/lms/status", { headers: getAuthHeaders() });
        if (res.ok) setConfig(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const syncRosters = async () => {
    try {
      const res = await fetch("/api/integrations/lms/sync", { method: "POST", headers: getAuthHeaders() });
      if (res.ok) setSyncResult(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const configure = async (body: Record<string, unknown>) => {
    try {
      const res = await fetch("/api/integrations/lms/configure", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) setConfig(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const pushAttendance = async (body: Record<string, unknown>) => {
    try {
      const res = await fetch("/api/integrations/lms/attendance", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) alert("Attendance pushed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="LMS Integration" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      {!!config && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(config as any, null, 2)}</pre>}
      <button onClick={syncRosters} className="rounded bg-blue-600 px-4 py-2 text-white">Sync Rosters</button>
      {!!syncResult && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(syncResult as any, null, 2)}</pre>}
    </div>
  );
}
