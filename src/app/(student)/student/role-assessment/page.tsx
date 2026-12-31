"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function RoleAssessmentPage() {
  const [status, setStatus] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/role-assessments/status", { headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setStatus(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const complete = async () => {
    try {
      await fetch("/api/role-assessments/complete", { method: "POST", headers: getAuthHeaders() });
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <SakugaPageShell>
      <div className="space-y-6 p-4 md:p-6">
        <PageHeader title="Role Assessment" />
        {loading && <Spinner />}
        {error && <p className="text-red-500">{error}</p>}
        {!!status && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(status as any, null, 2)}</pre>}
        <button onClick={complete} className="rounded bg-green-600 px-4 py-2 text-white">Complete Assessment</button>
      </div>
    </SakugaPageShell>
  );
}
