"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function HostelManagementPage() {
  const [housekeeping, setHousekeeping] = useState<unknown>(null);
  const [allotments, setAllotments] = useState<unknown>(null);
  const [sla, setSla] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [r1, r2, r3] = await Promise.all([
          fetch("/api/hostel/housekeeping", { headers: getAuthHeaders() }),
          fetch("/api/hostel/room-allotments", { headers: getAuthHeaders() }),
          fetch("/api/hostel/tickets/sla", { headers: getAuthHeaders() }),
        ]);
        if (r1.ok) setHousekeeping(await r1.json());
        if (r2.ok) setAllotments(await r2.json());
        if (r3.ok) setSla(await r3.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Hostel Management" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      {!!housekeeping && <><h3 className="font-semibold">Housekeeping</h3><pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(housekeeping as any, null, 2)}</pre></>}
      {!!allotments && <><h3 className="font-semibold">Room Allotments</h3><pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(allotments as any, null, 2)}</pre></>}
      {!!sla && <><h3 className="font-semibold">Ticket SLA</h3><pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(sla as any, null, 2)}</pre></>}
    </div>
  );
}
