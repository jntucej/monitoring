"use client";
import { useState, useEffect } from "react";
import { Search, X, RefreshCw } from "lucide-react";
import { Input, Button } from "@heroui/react";

interface Result { id: string; title: string; original_name: string; subject_code: string; subject_label?: string; unit_id: string | null; topic_id: string | null; category: string; content_type?: string; size_bytes: number; uploaded_at: string; location: string; }

export function GlobalSearch({ onResultSelect }: { onResultSelect: (r: Result) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!query.trim()) { setResults([]); setError(null); return; }
    const t = setTimeout(() => {
      setLoading(true); setError(null);
      fetch(`/api/resources/items/search?q=${encodeURIComponent(query.trim())}`, { credentials: "include" })
        .then(async (res) => {
          const json = await res.json().catch(() => null);
          setLoading(false);
          if (!res.ok || !json?.success) { setError(json?.message ?? "Search failed"); return; }
          setResults(json.data?.results ?? []);
        })
        .catch(() => { setLoading(false); setError("Network error"); });
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative w-full max-w-md">
        <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted pointer-events-none" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search across subjects…"
          className="w-full min-h-10 pl-9 pr-8 text-sm rounded-lg border border-border bg-bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
        />
        {query && (
          <button type="button" onClick={() => { setQuery(""); setResults([]); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary">
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {loading && <span className="text-xs text-text-muted">Searching…</span>}
      {error && <span className="text-xs text-action-danger">{error}</span>}
      {results.length > 0 && (
        <div className="border border-border rounded-lg bg-bg-surface overflow-hidden max-h-64 overflow-y-auto">
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onResultSelect(r)}
              className="w-full flex items-start gap-2 px-3 py-2 text-sm hover:bg-bg-elevated transition-colors focus:outline-none focus:bg-bg-elevated"
            >
              <div className="mt-0.5 size-3.5 shrink-0">
                {r.content_type?.startsWith("image") ? <span className="text-action-primary">🖼️</span> : r.content_type?.startsWith("video") ? <span className="text-action-primary">🎬</span> : <span className="text-action-secondary">📄</span>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-text-primary truncate">{r.title}</div>
                <div className="flex items-center gap-1 text-[10px] text-text-muted">
                  <span>{r.category}</span>
                  <span className="px-1">·</span>
                  <span>{r.subject_code}</span>
                  {r.unit_id && <span className="px-1">· Unit</span>}
                  {r.topic_id && <span className="px-1">· Topic</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
