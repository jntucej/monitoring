"use client";
import React, { useEffect, useState } from "react";
import { Spinner } from "@/components/shared/LoadingStates";
import { useAuthStore } from "@/stores/authStore";

export default function DataFetcher({ endpoint }: { endpoint: string }) {
  const token = useAuthStore((s) => s.token);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(endpoint, {
      headers: { Authorization: "Bearer " + (token || "") },
    })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)))
      .then(setData)
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [endpoint, token]);

  if (loading) return <Spinner />;
  if (error) return <div className="text-sm text-danger p-2">{error}</div>;
  if (!data) return <div className="text-sm text-text-muted p-2">No data</div>;
  return <div className="text-xs overflow-x-auto p-2"><pre className="whitespace-pre-wrap">{JSON.stringify(data, null, 2)}</pre></div>;
}
