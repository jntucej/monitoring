"use client";
import React, { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";

export default function WorkerTypeAndBlockPanel() {
  const token = useAuthStore((s) => s.token);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/worker-shifts", {
      headers: { Authorization: "Bearer " + (token || "") },
    })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)))
      .then(setData)
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <div className="p-4 text-sm text-text-muted">Loading…</div>;
  if (error) return <div className="p-4 text-sm text-danger">{error}</div>;

  return (
    <div className="p-4">
      <h2 className="text-lg font-semibold mb-3">WorkerTypeAndBlock</h2>
      <div className="rounded-lg border border-border bg-bg-surface p-3 text-xs overflow-x-auto">
        <pre className="whitespace-pre-wrap">{JSON.stringify(data, null, 2)}</pre>
      </div>
    </div>
  );
}
