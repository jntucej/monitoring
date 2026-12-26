"use client";

/**
 * EmojiPicker — accessible, dependency-free emoji picker for chat reactions.
 *
 * No HeroUI Pro emoji picker is assumed (it doesn't exist in the installed
 * @heroui/react version), so this is a self-contained, keyboard-navigable
 * grid built on the same curated emoji catalog as the chat stickers plus a
 * small superset of common reaction emojis.
 *
 * - Single-select emoji grid with `aria-pressed` for the user's own reaction
 *   state (toggles off on repeat selection).
 * - Search/filter + frequently-used recency section.
 * - Category tabs (people, objects, activities, symbols).
 * - Keyboard: arrow keys navigate, Enter/Space selects, Escape closes.
 * - Emits `onPick(emoji)` so the parent owns the toggle/rollback via useChatHub.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { Search, X, Clock, Smile, Heart, ThumbsUp, Sad, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";

type CategoryId = "frequent" | "people" | "objects" | "activities" | "symbols";

interface Category {
  id: CategoryId;
  label: string;
  icon: React.ElementType;
}

// Curated reaction-focused emoji superset (Unicode extended pictographic only,
// matching the server's validation gate in /api/chat/messages/[id]/reactions).
const EMOJIS: Record<CategoryId, string[]> = {
  frequent: ["👍", "❤️", "😂", "🙏", "🔥", "👏", "😄", "👀"],
  people: ["👋", "👍", "👎", "❤️", "😄", "😂", "😊", "😔", "🙏", "👀", "💪", "👌", "🙌", "👏", "🤗"],
  objects: ["🔥", "⭐", "🎉", "💯", "💡", "📎", "📄", "📚", "🎧", "☕", "📱", "💻"],
  activities: ["🏃", "🎯", "🏆", "🎮", "🏀", "⚽", "🎲", "🎭", "🎨", "🎸"],
  symbols: ["✅", "❌", "⚠️", "❓", "⁉️", "🔒", "🔓", "🕒", "📌", "📍"],
};

const CATEGORIES: Category[] = [
  { id: "frequent", label: "Frequent", icon: Clock },
  { id: "people", label: "People", icon: Smile },
  { id: "objects", label: "Objects", icon: Heart },
  { id: "activities", label: "Activities", icon: ThumbsUp },
  { id: "symbols", label: "Symbols", icon: Flame },
];

interface EmojiPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
  selectedEmoji?: string; // the emoji the current user has already reacted with
  "aria-label"?: string;
}

export function EmojiPicker({
  isOpen,
  onClose,
  onPick,
  selectedEmoji,
  "aria-label": ariaLabel = "Reaction emoji picker",
}: EmojiPickerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryId>("frequent");
  const gridRef = useRef<HTMLDivElement>(null);
  const activeIdxRef = useRef(-1);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const pool = category === "frequent" ? EMOJIS.frequent : EMOJIS[category];
    if (!q) return pool;
    return pool.filter((e) => e.toLowerCase().includes(q));
  }, [query, category]);

  const close = useCallback(() => {
    setQuery("");
    setCategory("frequent");
    activeIdxRef.current = -1;
    onClose();
  }, [onClose]);

  const pick = useCallback(
    (emoji: string) => {
      onPick(emoji);
      close();
    },
    [onPick, close],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (!gridRef.current) return;
      const buttons = Array.from(gridRef.current.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      if (!buttons.length) return;
      let idx = activeIdxRef.current;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        idx = Math.min(idx + 1, buttons.length - 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        idx = Math.max(idx - 1, 0);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        idx = Math.min(idx + 1, buttons.length - 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        idx = Math.max(idx - 1, 0);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        buttons[idx]?.click();
      }
      activeIdxRef.current = idx;
      buttons[idx]?.focus?.();
    },
    [close],
  );

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-50 flex items-center justify-center p-2"
      onKeyDown={handleKeyDown}
    >
      {/* Backdrop */}
      <button
        type="button"
        onClick={close}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        aria-hidden="true"
      />
      {/* Panel */}
      <div className="relative w-full max-w-md max-h-[80dvh] rounded-xl border border-border-subtle bg-bg-surface shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-border-subtle bg-bg-base px-3 py-2">
          <h2 className="text-sm font-semibold text-text-primary">React with emoji</h2>
          <button type="button" onClick={close} className="rounded-md p-1 text-text-muted hover:bg-bg-elevated" aria-label="Close emoji picker">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-3 py-2 border-b border-border-subtle bg-bg-base">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-text-muted" />
            <input
              type="search"
              autoFocus
              placeholder="Search emojis…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-md border border-border-subtle bg-bg-elevated text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
              aria-label="Filter emojis"
            />
          </div>
        </div>

        {/* Categories */}
        <div className="flex gap-1 overflow-x-auto px-3 py-2 border-b border-border-subtle bg-bg-base no-scrollbar">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            const EmojiIcon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  activeIdxRef.current = -1;
                }}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                  active
                    ? "bg-action-primary text-white"
                    : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                }`}
                aria-pressed={active}
              >
                <EmojiIcon className="h-4 w-4 shrink-0" />
                <span className="shrink-0">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Emoji grid */}
        <div
          ref={gridRef}
          className="grid grid-cols-7 gap-1 p-3 overflow-y-auto max-h-[44vh] no-scrollbar"
          role="listbox"
          aria-label="Select a reaction emoji"
        >
          {filtered.map((emoji) => {
            const pressed = emoji === selectedEmoji;
            return (
              <button
                key={emoji}
                type="button"
                role="option"
                aria-label={`React ${emoji}`}
                aria-pressed={pressed}
                onClick={() => pick(emoji)}
                className={`h-10 w-10 rounded-lg text-xl leading-none transition-colors ${
                  pressed
                    ? "bg-action-primary/20 text-text-primary ring-1 ring-action-primary"
                    : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>

        <div className="px-3 py-2 text-[10px] text-text-muted border-t border-border-subtle bg-bg-base">
          Selecting your own reaction again removes it.
        </div>
      </div>
    </div>
  );
}
