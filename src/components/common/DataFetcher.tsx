
"use client";
import React, { useEffect, useState } from "react";
import { Spinner } from "@/components/shared/LoadingStates";

export default function DataFetcher({ endpoint }: { endpoint: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(endpoint, { credentials: "include" })
      .then((r) => r.ok ? r.json() : r.text().then(t => { throw new Error(t) }))
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [endpoint]);

  if (loading) return <Spinner />;
  if (error) return <div className="text-danger">Error: {error}</div>;
  return <pre className="whitespace-pre-wrap">{JSON.stringify(data, null, 2)}</pre>;
}
