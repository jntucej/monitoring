"use client";

import { useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function AdminActivityAuthorityPage() {
  const [userId, setUserId] = useState("");
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/activity/authority-add", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, category, title }),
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
      <PageHeader title="Activity Authority Add" />
      {loading && <Spinner />}
      {error && <p className="text-red-500">{error}</p>}
      <input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="User ID" className="w-full rounded border px-3 py-2" />
      <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="w-full rounded border px-3 py-2" />
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full rounded border px-3 py-2" />
      <button onClick={submit} className="rounded bg-blue-600 px-4 py-2 text-white">Add Activity</button>
      {!!result && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(result as any, null, 2)}</pre>}
    </div>
  );
}
