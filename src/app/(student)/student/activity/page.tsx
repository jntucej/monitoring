"use client";

import { useEffect, useState } from "react";
import { Activity, Calendar } from "lucide-react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

interface ActivityItem {
  id: string;
  category?: string;
  title?: string;
  description?: string;
  created_at: string;
  [key: string]: unknown;
}

export default function StudentActivityPage() {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [res, summaryRes] = await Promise.all([
          fetch("/api/activity/me", { headers: getAuthHeaders() }),
          fetch("/api/activity/me/summary", { headers: getAuthHeaders() }),
        ]);
        if (res.ok) {
          const data = await res.json();
          setItems(data.items ?? []);
        }
        // Archive is available via /api/activity/me/archive for paginated history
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
        <PageHeader title="My Activity" />
        {loading && <Spinner />}
        {error && <p className="text-red-500">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="text-muted-foreground">No activity yet.</p>
        )}
        <div className="space-y-3">
          {items.map((item, i) => (
            <div key={item.id ?? i} className="rounded-lg border p-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">
                  {item.created_at ? new Date(item.created_at).toLocaleString() : ""}
                </span>
              </div>
              {item.title && <h3 className="mt-1 font-medium">{item.title}</h3>}
              {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
            </div>
          ))}
        </div>
      </div>
    </SakugaPageShell>
  );
}
