"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function PresencePage() {
  const [presence, setPresence] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/me/presence", { headers: getAuthHeaders() });
        if (res.ok) setPresence(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="My Presence" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      {!!presence && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(presence as any, null, 2)}</pre>}
    </div>
  );
}
