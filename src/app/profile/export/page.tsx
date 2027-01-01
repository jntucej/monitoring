"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function DataExportPage() {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);

  const doExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch("/api/users/me/export", { headers: getAuthHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Export My Data" />
      {error && <p className="text-red-500">{error}</p>}
      <button onClick={doExport} disabled={exporting} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
        {exporting ? "Exporting..." : "Export Data"}
      </button>
      {!!result && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(result as any, null, 2)}</pre>}
    </div>
  );
}
