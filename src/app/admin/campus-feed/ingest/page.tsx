"use client";

import { useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function CampusFeedIngestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);

  const ingest = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/campus-feed/ingest-pdf", {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setResult(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Campus Feed Ingest PDF" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      <input type="file" accept=".pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <button onClick={ingest} disabled={!file || loading} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
        Ingest PDF
      </button>
      {!!result && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(result as any, null, 2)}</pre>}
    </div>
  );
}
