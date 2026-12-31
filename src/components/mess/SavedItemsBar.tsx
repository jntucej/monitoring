"use client";

/**
 * SavedItemsBar — the mess in-charge's personal menu library.
 *
 * Saved items are added once and reused when building today's menu, so the
 * in-charge never has to re-type a dish code + label. Each chip can be
 * clicked to pre-fill the "add to today's meal" row, or removed (×).
 *
 * Calls:
 *   GET    /api/mess/saved-items   list the caller's own items
 *   POST   /api/mess/saved-items   add a new saved item
 *   DELETE /api/mess/saved-items/:id remove a saved item
 */

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";

interface SavedItem {
  id: string;
  code: string;
  label: string;
  createdAt: string;
}

interface SavedItemsBarProps {
  /** Called with (code, label) when the user picks a saved item for today's meal. */
  onSelect: (code: string, label: string) => void;
}

export function SavedItemsBar({ onSelect }: SavedItemsBarProps) {
  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const [items, setItems] = useState<SavedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Add form draft
  const [draft, setDraft] = useState({ code: "", label: "" });
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch("/api/mess/saved-items", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load saved items");
      const body = await res.json();
      setItems((body?.data?.items ?? []).map((i: any) => ({
        id: i.id,
        code: i.code,
        label: i.label,
        createdAt: i.createdAt,
      })));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load saved items");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addSaved = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = draft.code.trim().toUpperCase();
    const label = draft.label.trim();
    if (!code || !label) return;
    setAdding(true);
    try {
      const res = await fetch("/api/mess/saved-items", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ code, label }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error?.message ?? "Failed to save item");
      }
      setDraft({ code: "", label: "" });
      successToast(`Saved "${code}" to your menu library`);
      void load();
    } catch (e) {
      errorToast(e instanceof Error ? e.message : "Failed to save item");
    } finally {
      setAdding(false);
    }
  };

  const removeSaved = async (id: string) => {
    if (!window.confirm("Remove this saved item?")) return;
    try {
      const res = await fetch(`/api/mess/saved-items/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to remove item");
      setItems((cur) => cur.filter((i) => i.id !== id));
      successToast("Removed from library");
    } catch (e) {
      errorToast(e instanceof Error ? e.message : "Failed to remove item");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span className="animate-pulse rounded-full bg-border h-2 w-2" />
        <span>Loading saved items…</span>
      </div>
    );
  }

  return (
    <div className="surface-card space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          My menu library
        </h3>
        <p className="text-[10px] text-text-muted">
          Add once, pick when building today&rsquo;s menu
        </p>
      </div>

      {err && (
        <div className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-600">{err}</div>
      )}

      {/* Saved chips */}
      <div className="flex flex-wrap gap-2">
        {items.length === 0 ? (
          <p className="text-[10px] text-text-muted italic">
            No saved items yet. Add one below.
          </p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="inline-flex items-center gap-1.5 rounded-lg bg-bg-elevated px-2.5 py-1 border border-border"
            >
              <button
                type="button"
                onClick={() => onSelect(item.code, item.label)}
                className="flex items-center gap-1 text-xs font-medium text-text-primary hover:text-action-primary"
                title={`Add ${item.label} to today&rsquo;s meal`}
              >
                <span>{item.code}</span>{item.label ? <span>— {item.label}</span> : null}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeSaved(item.id);
                }}
                className="rounded p-1 text-text-muted hover:bg-bg-base hover:text-rose-500"
                title="Remove from library"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Add to library form */}
      <form onSubmit={addSaved} className="flex flex-wrap items-end gap-2">
        <input
          type="text"
          value={draft.code}
          onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
          placeholder="CODE (e.g. PANEER)"
          className="min-h-9 w-24 rounded-lg bg-bg-base px-2 py-1 text-xs font-mono uppercase text-text-primary placeholder:font-sans placeholder:normal-case"
        />
        <input
          type="text"
          value={draft.label}
          onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
          placeholder="Label"
          className="min-h-9 flex-1 rounded-lg bg-bg-base px-2 py-1 text-xs text-text-primary"
        />
        <button
          type="submit"
          disabled={adding || !draft.code.trim() || !draft.label.trim()}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-action-primary px-2 text-[10px] font-semibold text-white disabled:opacity-50"
        >
          <Plus className="h-3 w-3" /> Save
        </button>
        {adding && (
          <span className="text-[10px] text-text-muted animate-pulse">saving…</span>
        )}
      </form>
    </div>
  );
}
