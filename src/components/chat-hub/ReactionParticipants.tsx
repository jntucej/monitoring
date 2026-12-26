"use client";

/**
 * ReactionParticipants — reveals who reacted to a message.
 *
 * Clicking a reaction count chips opens this list, showing each participant
 * (server-supplied `user_ids`) with the current user's entry flagged.
 * Display names fall back to a shortened user_id since MessageList only
 * carries user_ids (no separate name lookup). Kept presentational — the
 * parent owns open/close state.
 */

interface ReactionParticipantsProps {
  isOpen: boolean;
  onClose: () => void;
  emoji: string;
  count: number;
  participants: string[]; // user_ids
  currentUserId: string | null;
  "aria-label"?: string;
}

export function ReactionParticipants({
  isOpen,
  onClose,
  emoji,
  count,
  participants,
  currentUserId,
  "aria-label": ariaLabel = "People who reacted",
}: ReactionParticipantsProps) {
  const meIdx = participants.indexOf(currentUserId ?? "");
  const me = meIdx >= 0;
  const others = participants.filter((id) => id !== currentUserId);

  if (!isOpen) return null;

  const label = (id: string) =>
    id.length > 6 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-50 flex items-center justify-center p-2"
    >
      <button type="button" onClick={onClose} className="absolute inset-0 bg-black/40 backdrop-blur-sm" aria-hidden="true" />

      <div className="relative w-full max-w-md rounded-xl border border-border-subtle bg-bg-surface shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-border-subtle bg-bg-base px-3 py-2">
          <h2 className="text-sm font-semibold text-text-primary">
            <span className="text-lg">{emoji}</span>{" "}
            <span className="align-text-bottom text-xs font-medium text-text-secondary">
              {count} {count === 1 ? "reaction" : "reactions"}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-text-muted hover:bg-bg-elevated"
            aria-label="Close reaction list"
          >
            <span className="text-[13px] leading-none">×</span>
          </button>
        </div>

        <div className="px-3 py-2">
          {me && (
            <div className="mb-2 flex items-center gap-2 rounded-md bg-action-primary/10 px-2 py-1.5 text-xs text-action-primary">
              <span className="text-lg">{emoji}</span>
              <span className="font-medium">You</span> reacted.
            </div>
          )}
          {others.length > 0 ? (
            <ul className="space-y-1">
              {others.map((id) => (
                <li key={id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-bg-elevated transition-colors">
                  <span className="shrink-0 rounded-full bg-bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-text-primary">
                    {label(id).toUpperCase()}
                  </span>
                  <span className="text-xs text-text-primary">{label(id)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-text-muted text-center py-2">No other participants.</p>
          )}
        </div>

        <div className="border-t border-border-subtle bg-bg-base px-3 py-2">
          <button type="button" onClick={onClose} className="w-full rounded-md py-1.5 text-xs font-medium text-action-primary hover:bg-bg-elevated">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
