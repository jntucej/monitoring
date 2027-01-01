"use client";

import { useEffect, useState } from "react";
import { Shield, LogOut } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function ProfileSessionsPage() {
  const [sessions, setSessions] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/me/sessions", { headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setSessions(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const revokeOthers = async () => {
    try {
      await fetch("/api/me/sessions/revoke-others", { method: "POST", headers: getAuthHeaders() });
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Active Sessions" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      {!loading && !error && !!sessions && (
        <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">
          {JSON.stringify(sessions as any, null, 2)}
        </pre>
      )}
      <button onClick={revokeOthers} className="rounded bg-red-600 px-4 py-2 text-white">
        <LogOut className="mr-2 inline h-4 w-4" />
        Revoke Other Sessions
      </button>
    </div>
  );
}
