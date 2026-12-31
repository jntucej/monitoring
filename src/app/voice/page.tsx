"use client";

import { useState } from "react";
import { Mic } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

export default function VoicePage() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const interpret = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/interpret", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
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
      <PageHeader title="Voice Commands" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Speak or type a command..."
        className="w-full rounded border px-3 py-2"
      />
      <button onClick={interpret} disabled={loading || !text} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
        {loading ? "Interpreting..." : "Interpret"}
      </button>
      {error && <p className="text-red-500">{error}</p>}
      {!!result && <pre className="overflow-auto rounded-lg border bg-muted p-4 text-sm">{JSON.stringify(result as any, null, 2)}</pre>}
    </div>
  );
}
