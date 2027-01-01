"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function StudentCalendarPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/calendar/me?date=${date}`, { headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        setData(d);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, [date]);

  return (
    <SakugaPageShell>
      <div className="space-y-6 p-4 md:p-6">
        <PageHeader title="My Calendar" />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded border px-3 py-1.5"
        />
        {loading && <Spinner />}
        {error && <p className="text-red-500">{error}</p>}
        {!loading && !error  && !!data && (
          <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">
            {JSON.stringify(data, null, 2)}
          </pre>
        )}
      </div>
    </SakugaPageShell>
  );
}
