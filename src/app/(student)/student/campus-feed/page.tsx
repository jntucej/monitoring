"use client";

import { useEffect, useState } from "react";
import { Rss, FileText } from "lucide-react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function StudentCampusFeedPage() {
  const [feed, setFeed] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [res, summaryRes] = await Promise.all([
          fetch("/api/campus-feed/me", { headers: getAuthHeaders() }),
          fetch("/api/campus-feed/me/summary", { headers: getAuthHeaders() }),
        ]);
        if (res.ok) {
          const data = await res.json();
          setFeed(data);
        }
        if (summaryRes.ok) {
          const summary = await summaryRes.json();
          console.log("Campus feed summary:", summary);
        }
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
        <PageHeader title="Campus Feed" />
        {loading && <Spinner />}
        {error && <p className="text-red-500">{error}</p>}
        {!loading && !error && !!feed && (
          <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">
            {JSON.stringify(feed as any, null, 2)}
          </pre>
        )}
      </div>
    </SakugaPageShell>
  );
}
