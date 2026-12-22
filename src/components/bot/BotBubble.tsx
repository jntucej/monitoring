"use client";
import { memo, useState } from "react";
import { motion } from "framer-motion";
import { ThumbsUp, ThumbsDown, AlertCircle, RotateCcw, Copy, RefreshCw, CheckCircle2, Send } from "lucide-react";
import { MarkdownLite } from "./MarkdownLite";
import { CitationChip } from "./CitationChip";
import { useBotStore, type BotMsg } from "./store";
import { playAudioFeedback } from "@/lib/sound";
import { useApi } from "@/hooks/useApi";
import { useOptionalToast } from "@/components/ui/toast";

interface BubbleProps {
  m: BotMsg;
  onFeedback: (id: string, f: -1 | 1) => void;
  onRetry: (text: string) => void;
  thanksLabel: string;
  retryLabel: string;
}

export const BotBubble = memo(function BotBubble({
  m, onFeedback, onRetry, thanksLabel, retryLabel,
}: BubbleProps) {
  const isUser = m.role === "user";
  const cites = m.citations ?? [];
  const api = useApi();
  const toast = useOptionalToast();
  const [thanked, setThanked] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const isError = m.status === "error";
  const isStreaming = m.status === "streaming";
  // Feedback is only valid once the message has been persisted server-side
  // (dbId present) and is no longer streaming — clicking earlier would 404
  // on a dbId that doesn't exist yet.
  const canGiveFeedback = !isStreaming && !isError && !!m.dbId;

  const give = (f: -1 | 1) => {
    if (!canGiveFeedback || thanked) return;
    onFeedback(m.id, f);
    setThanked(true);
    playAudioFeedback(f === 1 ? "success" : "warning");
  };

  const retryThis = () => {
    onRetry(m.__retryOf ?? "");
  };

  const confirmDraft = async () => {
    if (!m.draft || draftBusy) return;
    setDraftBusy(true);
    setDraftError(null);
    try {
      const res = await api.post(m.draft.endpoint, m.draft.payload);
      if (!res.success) {
        const message = res.error ?? "Failed to execute the proposed action.";
        setDraftError(message);
        toast?.addToast({
          message: `Could not execute action: ${message}`,
          variant: "error",
        });
        return;
      }
      toast?.addToast({
        message: "Action confirmed and executed.",
        variant: "success",
      });
      useBotStore.getState().setDraftAction(m.id, null);
    } catch {
      const message = "Failed to execute the proposed action.";
      setDraftError(message);
      toast?.addToast({
        message: "Could not execute action. Please try again.",
        variant: "error",
      });
    } finally {
      setDraftBusy(false);
    }
  };

  const dismissDraft = () => {
    setDraftError(null);
    useBotStore.getState().setDraftAction(m.id, null);
  };

  return (
    <motion.div
      layout="position"
      data-msg-id={m.id}
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={isUser ? "flex justify-end" : "flex justify-start"}
    >
      <div className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed
        ${isUser
          ? "bg-action-success text-white rounded-br-md"
          : isError
            ? "bg-rose-500/10 border border-rose-500/30 text-text-primary rounded-bl-md"
            : "bg-bg-elevated text-text-primary rounded-bl-md"}`}
      >
        {isError && (
          <div className="flex items-center gap-1.5 mb-1.5 text-action-danger text-xs font-medium">
            <AlertCircle className="h-3.5 w-3.5" />
            <span>Error</span>
          </div>
        )}

        <div className="break-words">
          {m.content ? (
            isUser ? (
              <div className="whitespace-pre-wrap">{m.content}</div>
            ) : (
              <MarkdownLite content={m.content} />
            )
          ) : isStreaming ? (
            <span className="inline-flex items-center gap-1 py-0.5">
              <span className="size-2 rounded-full bg-current animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="size-2 rounded-full bg-current animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="size-2 rounded-full bg-current animate-bounce" style={{ animationDelay: "300ms" }} />
            </span>
          ) : null}
        </div>

        {!isUser && cites.length > 0 && !isStreaming && (
          <div className="surface-card mt-2 pt-2">
            <CitationChip cites={cites} />
          </div>
        )}

        {!isUser && m.toolData !== undefined && (
          <details className="mt-2 rounded-lg border border-border bg-bg-base p-2 text-xs">
            <summary className="cursor-pointer font-medium text-text-secondary">
              Scoped tool data
            </summary>
            <pre className="mt-2 overflow-x-auto text-[11px] text-text-secondary">
              {JSON.stringify(m.toolData, null, 2)}
            </pre>
          </details>
        )}

        {!isUser && m.draft && (
          <div className="mt-2 space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              <span>Proposed action draft — confirmation required</span>
            </div>
            <p className="text-xs font-medium text-text-primary">{m.draft.title}</p>
            <p className="text-xs text-text-secondary">{m.draft.summary}</p>
            {m.draft.approval_chain?.length > 0 && (
              <p className="text-[11px] text-text-muted">
                Approval chain: {m.draft.approval_chain.join(" → ")}
              </p>
            )}
            {draftError && (
              <p role="alert" className="text-xs text-action-danger">
                {draftError}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => void confirmDraft()}
                disabled={draftBusy}
                className="inline-flex items-center gap-1 rounded-md bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                <Send className="size-3.5" aria-hidden="true" />
                {draftBusy ? "Submitting…" : "Confirm & Send"}
              </button>
              <button
                type="button"
                onClick={dismissDraft}
                disabled={draftBusy}
                className="rounded-md border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated disabled:opacity-50"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {!isUser && !isStreaming && m.content && (
          <div className="mt-2 flex items-center gap-2">
            {isError ? (
              <button
                onClick={retryThis}
                className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-action-success transition"
              >
                <RotateCcw className="size-3.5" /> {retryLabel}
              </button>
            ) : (
              <>
                {/* Regenerate — same question, new answer (not a new user
                    message). Distinct from retry, which re-sends the
                    question after an error. */}
                <button
                  onClick={() => onRetry(m.__retryOf ?? "")}
                  aria-label="Regenerate response"
                  title="Regenerate"
                  className="text-text-muted hover:text-action-success transition active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                {/* Copy — the most-requested assistant feature: quoting an
                    answer into a ticket or email. */}
                <button
                  onClick={() => void navigator.clipboard.writeText(m.content)}
                  aria-label="Copy response"
                  title="Copy"
                  className="text-text-muted hover:text-action-success transition active:scale-95"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                {canGiveFeedback && (
                <>
                <button
                    aria-label="Good response"
                    aria-pressed={m.feedback === 1}
                    onClick={() => give(1)}
                    className="text-text-muted hover:text-action-success transition active:scale-95"
                  >
                    <ThumbsUp aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    aria-label="Poor response"
                    aria-pressed={m.feedback === -1}
                    onClick={() => give(-1)}
                    className="text-text-muted hover:text-action-danger transition active:scale-95"
                  >
                    <ThumbsDown aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </>
                )}
                {thanked && (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-xs text-text-muted"
                  >
                    {thanksLabel}
                  </motion.span>
                )}
              </>
            )}
            {!thanked && !isError && !canGiveFeedback && (
              <span className="text-xs text-text-muted opacity-60">Offline</span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
});
