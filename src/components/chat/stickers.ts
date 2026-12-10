/**
 * Sticker catalog for group chat.
 *
 * A sticker is a curated emoji (no binary uploads) sent as a
 * chat_messages row with `message_type='sticker'`, `body=<label>`,
 * and `metadata.sticker={code, emoji}`. The server mirrors this list
 * in database/migrations/20271223000001_chat_stickers.sql
 * (public.chat_sticker_catalog). Keep the two in sync.
 */
export interface Sticker {
  code: string;
  label: string;
  emoji: string;
}

export const STICKERS: Sticker[] = [
  { code: "wave", label: "Wave", emoji: "👋" },
  { code: "thumbs", label: "Thumbs up", emoji: "👍" },
  { code: "clap", label: "Clap", emoji: "👏" },
  { code: "joy", label: "Joy", emoji: "😄" },
  { code: "laugh", label: "Laugh", emoji: "😂" },
  { code: "heart", label: "Heart", emoji: "❤️" },
  { code: "fire", label: "Fire", emoji: "🔥" },
  { code: "star", label: "Star", emoji: "⭐" },
  { code: "party", label: "Party", emoji: "🎉" },
  { code: "eyes", label: "Eyes", emoji: "👀" },
  { code: "pray", label: "Pray", emoji: "🙏" },
  { code: "cool", label: "Cool", emoji: "😎" },
  { code: "sad", label: "Sad", emoji: "😔" },
  { code: "ok", label: "OK", emoji: "👌" },
  { code: "muscle", label: "Strong", emoji: "💪" },
  { code: "idea", label: "Idea", emoji: "💡" },
];

/** Resolve a sticker by code (falls back to the first if unknown). */
export function stickerByCode(code: string | undefined): Sticker | null {
  if (!code) return null;
  return STICKERS.find((s) => s.code === code) ?? null;
}

/**
 * Parse the sticker payload out of a message row. Returns the resolved
 * sticker if this is a sticker message, else null.
 */
export function stickerFromMessage(metadata: Record<string, unknown> | null, messageType: string | null | undefined): Sticker | null {
  if (messageType !== "sticker" || !metadata) return null;
  const s = metadata.sticker;
  const code = typeof s === "object" && s !== null ? (s as { code?: string }).code : undefined;
  const emoji = typeof s === "object" && s !== null ? (s as { emoji?: string }).emoji : undefined;
  const resolved = stickerByCode(code);
  return resolved ?? (emoji ? { code: code ?? "custom", label: "Sticker", emoji } : null);
}
