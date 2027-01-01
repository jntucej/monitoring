"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function AdminAchievementsPage() {
  const [templates, setTemplates] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/achievements/templates", { headers: getAuthHeaders() });
        if (res.ok) setTemplates(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const award = async (code: string, userId: string) => {
    try {
      await fetch("/api/achievements/award", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ achievement_code: code, user_id: userId }),
      });
      alert("Awarded");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Achievements Management" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      {!!templates && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(templates as any, null, 2)}</pre>}
    </div>
  );
}
