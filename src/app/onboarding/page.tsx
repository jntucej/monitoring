"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Rocket } from "lucide-react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function OnboardingStatusPage() {
  const [status, setStatus] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/onboarding/status", { headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setStatus(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <SakugaPageShell>
      <div className="space-y-6 p-4 md:p-6">
        <PageHeader title="Onboarding Status" />
        {loading && <Spinner />}
        {error && <p className="text-red-500">{error}</p>}
        {!!status && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(status as any, null, 2)}</pre>}
      </div>
    </SakugaPageShell>
  );
}
