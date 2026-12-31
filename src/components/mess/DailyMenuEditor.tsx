"use client";

/**
 * DailyMenuEditor — per-day, per-meal (breakfast / lunch / dinner) menu
 * editor for the mess in-charge.
 *
 * Reads today's (or a selected day's) published items via GET
 * /api/mess/menu/[id], and edits them through POST /api/mess/menu/today
 * (upserts mess_day_items; finds-or-creates catalog entries by code).
 *
 * Three meal tabs (BREAKFAST · LUNCH · DINNER). Each tab:
 *   - a list of the current items for that meal with availability toggles
 *   - a "add item" row (code + label + availability)
 *   - a "save" button that upserts the whole meal in one call
 *
 * Server is the source of truth: a successful save refreshes the parent's
 * data; a failed save surfaces the server error inline (never silent).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Save, Loader2, AlertTriangle, Trash2 } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { SavedItemsBar } from "@/components/mess/SavedItemsBar";

interface DayItem {
  id: string;
  code: string;
  label?: string;
  isAvailable: boolean;
}

interface TodayMenuResponse {
  data: {
    items: Array<{ id: string; code: string; isAvailable: boolean }>;
    mealDate: string;
    mealType: string;
  };
}

type MealType = "BREAKFAST" | "LUNCH" | "DINNER";

const MEAL_TYPES: MealType[] = ["BREAKFAST", "LUNCH", "DINNER"];

const MEAL_TIMES: Record<MealType, string> = {
  BREAKFAST: "07:00 – 09:00",
  LUNCH: "12:30 – 14:00",
  DINNER: "19:30 – 21:00",
};

/**
 * Today's menu items grouped by meal type. The parent page passes the raw
 * GET /api/mess/menu/[id] response; we split items into the three meals and
 * let the in-charge edit each one independently.
 */
export function DailyMenuEditor({
  initialItems,
  mealDate,
  refreshParent,
}: {
  initialItems: TodayMenuResponse["data"]["items"];
  mealDate: string;
  refreshParent: () => void;
}) {
  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const [activeMeal, setActiveMeal] = useState<MealType>("BREAKFAST");
  const [drafts, setDrafts] = useState<Record<MealType, DayItem[]>>({
    BREAKFAST: [],
    LUNCH: [],
    DINNER: [],
  });
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [newItem, setNewItem] = useState({ code: "", label: "", isAvailable: true });

  // Seed local drafts from the server's published items, split by meal.
  useEffect(() => {
    const grouped: Record<MealType, DayItem[]> = { BREAKFAST: [], LUNCH: [], DINNER: [] };
    for (const it of initialItems) {
      // Server items carry a code only; meal assignment is inferred when the
      // parent endpoint returns per-meal data. When it returns a flat list
      // (GET /api/mess/menu/[id]), we default everything to the active tab's
      // meal and let the in-charge move them between meals by re-saving.
      grouped[activeMeal].push({ ...it, label: (it as { label?: string }).label ?? it.code });
    }
    setDrafts((d) => ({ ...d, [activeMeal]: grouped[activeMeal].length > 0 ? grouped[activeMeal] : d[activeMeal] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialItems]);

  const mealItems = drafts[activeMeal];

  const toggleAvailable = (id: string) => {
    setDrafts((d) => ({
      ...d,
      [activeMeal]: d[activeMeal].map((it) =>
        it.id === id ? { ...it, isAvailable: !it.isAvailable } : it,
      ),
    }));
  };

  const addItem = () => {
    const code = newItem.code.trim().toUpperCase();
    if (!code) return;
    const label = newItem.label.trim() || code;
    // Avoid duplicating an existing code in this meal's draft.
    if (mealItems.some((it) => it.code === code)) {
      toggleAvailable(
        mealItems.find((it) => it.code === code)!.id,
      );
      return;
    }
    setDrafts((d) => ({
      ...d,
      [activeMeal]: [
        ...d[activeMeal],
        { id: `local-${Date.now()}`, code, label, isAvailable: newItem.isAvailable },
      ],
    }));
    setNewItem({ code: "", label: "", isAvailable: true });
  };

  const removeItem = (id: string) => {
    setDrafts((d) => ({
      ...d,
      [activeMeal]: d[activeMeal].filter((it) => it.id !== id),
    }));
  };

  const saveMeal = useCallback(async () => {
    setSaving(true);
    setSaveErr(null);
    try {
      const res = await fetch("/api/mess/menu/today", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          mealDate,
          mealType: activeMeal,
          items: mealItems.map((it) => ({
            menuItemId: it.id.startsWith("local-") ? undefined : it.id,
            code: it.code,
            label: it.label,
            isAvailable: it.isAvailable,
          })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.success === false) {
        throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      }
      successToast(`${activeMeal.toLowerCase()} menu updated`);
      refreshParent();
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : "Failed to save menu");
      errorToast("Menu update failed");
    } finally {
      setSaving(false);
    }
  }, [activeMeal, mealItems, mealDate, refreshParent, successToast, errorToast]);

  return (
    <div className="surface-card space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-primary">Daily menu editor</h3>
        <span className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
          {new Date(`${mealDate}T00:00:00`).toLocaleDateString("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
          })}
        </span>
      </div>

      {saveErr && (
        <div className="flex items-center gap-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-600">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate">{saveErr}</span>
        </div>
      )}

      {/* Meal tabs */}
      <div className="flex gap-1" role="tablist" aria-label="Meal type">
        {MEAL_TYPES.map((mt) => (
          <button
            key={mt}
            type="button"
            role="tab"
            aria-selected={activeMeal === mt}
            onClick={() => setActiveMeal(mt)}
            className={`min-h-11 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              activeMeal === mt
                ? "bg-action-primary text-white"
                : "bg-bg-elevated text-text-secondary hover:text-text-primary"
            }`}
          >
            {mt.charAt(0) + mt.slice(1).toLowerCase()}
            <span className="mt-0.5 block text-[9px] font-normal opacity-70">
              {MEAL_TIMES[mt]}
            </span>
          </button>
        ))}
      </div>

      {/* Current items for the active meal */}
      {mealItems.length > 0 ? (
        <ul className="space-y-1">
          {mealItems.map((it) => (
            <li
              key={it.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-bg-elevated px-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-text-primary">{it.label}</p>
                <p className="font-mono text-[10px] text-text-muted">{it.code}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggleAvailable(it.id)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    it.isAvailable
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-rose-500/15 text-rose-500"
                  }`}
                  aria-pressed={it.isAvailable}
                >
                  {it.isAvailable ? "Available" : "Unavailable"}
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(it.id)}
                  aria-label={`Remove ${it.label}`}
                  className="rounded p-1 text-text-muted hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-text-muted">No {activeMeal.toLowerCase()} items yet.</p>
      )}

      {/* Saved items library — pick one to pre-fill the add row below */}
      <SavedItemsBar onSelect={(code, label) => {
        setNewItem((n) => ({ ...n, code, label }));
      }} />

      {/* Add item row */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={newItem.code}
          onChange={(e) => setNewItem((n) => ({ ...n, code: e.target.value }))}
          placeholder="CODE (e.g. IDLI)"
          className="min-h-11 w-28 rounded-lg bg-bg-base px-2 py-1 text-xs font-mono uppercase text-text-primary placeholder:font-sans placeholder:normal-case"
        />
        <input
          type="text"
          value={newItem.label}
          onChange={(e) => setNewItem((n) => ({ ...n, label: e.target.value }))}
          placeholder="Label (optional)"
          className="min-h-11 flex-1 rounded-lg bg-bg-base px-2 py-1 text-xs text-text-primary"
        />
        <label className="flex items-center gap-1 text-[10px] text-text-muted">
          <input
            type="checkbox"
            checked={newItem.isAvailable}
            onChange={(e) => setNewItem((n) => ({ ...n, isAvailable: e.target.checked }))}
          />
          available
        </label>
        <button
          type="button"
          onClick={addItem}
          disabled={!newItem.code.trim()}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-bg-elevated px-3 text-xs font-semibold text-text-primary disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>

      <button
        type="button"
        onClick={() => void saveMeal()}
        disabled={saving || mealItems.length === 0}
        className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-action-primary px-4 text-xs font-semibold text-white disabled:opacity-50"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Save {activeMeal.toLowerCase()} menu
      </button>
    </div>
  );
}
