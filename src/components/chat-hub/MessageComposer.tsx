"use client";

/**
 * MessageComposer — rich-ish message input for the hub.
 *
 * Multiline (Enter to send, Shift+Enter for newline), reply-context chip,
 * @mention autocomplete, emoji/sticker picker, and @bot/@agent fast paths.
 * Attachments are rendered as a preview chip when provided; upload progress
 * is surfaced by the parent (the hub wires real file APIs when available —
 * no fake progress bars).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { AtSign, Bot, Paperclip, Send, Smile, X } from "lucide-react";
import { Avatar, TextArea } from "@heroui/react";
import { Button } from "@/components/ui/button";
import { STICKERS, type Sticker } from "@/components/chat/stickers";

const EMOJI_SET = ["😀","😄","😂","🙂","😉","😎","🤔","😢","😡","👍","👎","🙏","🔥","🎉","❤️","💯","🚀","✅","❌","⚠️"];

export function MessageComposer({
  group,
  sending,
  replyTo,
  onClearReply,
  onSend,
  onSendSticker,
  mentionTargets,
}: {
  group: import("@/hooks/useChatHub").HubGroup;
  sending: boolean;
  replyTo: import("@/hooks/useChatHub").HubMessage | null;
  onClearReply: () => void;
  onSend: (text: string, opts?: { replyTo?: string }, file?: File) => void;
  onSendSticker: (s: Sticker) => void;
  mentionTargets: { id: string; name: string; role: string }[];
}) {
  const [value, setValue] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(`chat_draft:${group.slug}`) || "";
    }
    return "";
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (value) {
        localStorage.setItem(`chat_draft:${group.slug}`, value);
      } else {
        localStorage.removeItem(`chat_draft:${group.slug}`);
      }
    }
  }, [value, group.slug]);

  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const readOnly = group.announcement_only;

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionTargets
      .filter((t) => t.name.toLowerCase().includes(q) || t.role.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, mentionTargets]);

  function autoGrow() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }

  function onTextChange(v: string) {
    setValue(v);
    setMentionQuery(
      (() => {
        const caret = taRef.current?.selectionStart ?? v.length;
        const before = v.slice(0, caret);
        const m = before.match(/@([\w]*)$/);
        return m ? m[1] : null;
      })(),
    );
    autoGrow();
  }

  function acceptMention(name: string) {
    const caret = taRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/@[\w]*$/, `@${name} `);
    const after = value.slice(caret);
    setValue(before + after);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      taRef.current?.focus();
      taRef.current?.setSelectionRange(before.length, before.length);
    });
  }

  function submit() {
    const text = value.trim();
    if (!text || sending || readOnly) return;
    onSend(text, replyTo ? { replyTo: replyTo.id } : undefined, attachment ?? undefined);
    setValue("");
    setMentionQuery(null);
    setAttachment(null);
    setUploadPct(0);
    onClearReply();
    requestAnimationFrame(autoGrow);
  }

  function onFilePicked(f: File | null) {
    setAttachment(f);
    if (!f) setUploadPct(0);
    else setUploadPct(100); // file staged; the hub sends it on submit (upload API TBD)
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="border-t border-border-subtle bg-bg-surface p-3 pb-safe"
      aria-label={`Compose message in ${group.name}`}
    >
      {replyTo && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-action-primary/50 bg-bg-elevated px-2.5 py-1.5 text-xs">
          <span className="font-medium text-text-primary">Replying to {replyTo.sender_name ?? "a message"}</span>
          <span className="min-w-0 flex-1 truncate text-text-muted">{replyTo.body}</span>
          <Button variant="ghost" size="sm" type="button" onClick={onClearReply} aria-label="Cancel reply" className="rounded p-0.5">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {attachment && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-base px-2.5 py-1.5 text-xs">
          <Paperclip className="h-3.5 w-3.5 text-text-muted" />
          <span className="min-w-0 flex-1 truncate text-text-secondary">{attachment.name}</span>
          <span className="tabular-nums text-[10px] text-text-muted">{uploadPct > 0 ? "staged" : `${uploadPct}%`}</span>
          <Button variant="ghost" size="sm" type="button" onClick={() => onFilePicked(null)} aria-label="Remove attachment" className="rounded p-0.5">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {mentionMatches.length > 0 && (
        <div className="relative mb-2">
          <div className="absolute left-0 right-0 top-full z-20 rounded-lg border border-border-subtle bg-bg-surface p-1 shadow-md">
            {mentionMatches.map((t) => (
              <Button key={t.id} variant="secondary" size="sm" type="button" onClick={() => acceptMention(t.name)} className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs rounded-md">
                <Avatar className="h-6 w-6 rounded-full bg-bg-elevated text-[10px] font-semibold text-text-secondary">
                  {t.name.slice(0, 2).toUpperCase()}
                </Avatar>
                <span className="font-medium text-text-primary">{t.name}</span>
                <span className="ml-auto text-[10px] text-text-muted">{t.role}</span>
              </Button>
            ))}
          </div>
          <span className="sr-only">Suggested mentions</span>
        </div>
      )}

      {(emojiOpen || stickerOpen) && (
        <div className="mb-2 rounded-lg border border-border-subtle bg-bg-base p-2">
          {emojiOpen && (
            <div className="grid grid-cols-10 gap-0.5" role="listbox" aria-label="Emoji">
              {EMOJI_SET.map((e) => (
                <Button key={e} variant="ghost" size="sm" type="button" onClick={() => { setValue((v) => v + e); setEmojiOpen(false); taRef.current?.focus(); }} className="h-8 w-8 rounded text-lg">
                  {e}
                </Button>
              ))}
            </div>
          )}
          {stickerOpen && (
            <div className="grid grid-cols-8 gap-1.5" role="listbox" aria-label="Stickers">
              {STICKERS.map((s) => (
                <Button key={s.code} variant="ghost" size="sm" type="button" title={s.label} onClick={() => { onSendSticker(s); setStickerOpen(false); }} className="h-9 w-9 rounded text-xl">
                  {s.emoji}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex items-end gap-1.5">
        <div className="relative flex-1">
          <TextArea
            ref={taRef}
            value={value}
            onChange={(e) => onTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !mentionQuery) {
                e.preventDefault();
                submit();
              }
              if (e.key === "Enter" && mentionQuery && mentionMatches.length > 0) {
                e.preventDefault();
                acceptMention(mentionMatches[0].name);
              }
            }}
            placeholder={readOnly ? "This space is announcement-only" : `Message ${group.name} — @ to mention, or "@bot <question>" to ask the copilot`}
            aria-label="Message"
            disabled={readOnly}
            className="w-full resize-none rounded-lg border border-border-subtle bg-bg-base px-3 py-2.5 pr-3 text-[13.5px] leading-relaxed text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action-primary disabled:opacity-60"
          />
        </div>
        <Button variant="ghost" size="sm" type="button" onClick={() => { setMentionQuery(null); const ta = taRef.current; if (!ta) return; const pos = ta.selectionStart ?? ta.value.length; setValue(ta.value.slice(0, pos) + "@" + ta.value.slice(pos)); requestAnimationFrame(() => ta.focus()); }} title="Mention" aria-label="Mention a member" className="h-10 w-10 rounded-lg border border-border-subtle">
          <AtSign className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" type="button" onClick={() => { setStickerOpen((o) => !o); setEmojiOpen(false); }} title="Sticker" aria-label="Send a sticker" aria-pressed={stickerOpen} className={`h-10 w-10 rounded-lg border ${stickerOpen ? "border-action-primary/40 bg-bg-elevated text-text-primary" : "border-border-subtle text-text-muted"}`}>
          <Smile className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" type="button" onClick={() => { setEmojiOpen((o) => !o); setStickerOpen(false); }} aria-label="Pick an emoji" aria-pressed={emojiOpen} className={`h-10 w-10 rounded-lg border ${emojiOpen ? "border-action-primary/40 bg-bg-elevated" : "border-border-subtle text-text-muted"}`} title="Emoji">
          <Smile className="hidden" />
          <span className="text-base leading-none" role="img" aria-hidden>😊</span>
        </Button>
        <input ref={fileRef} type="file" className="hidden" aria-label="Attach a file" onChange={(e) => onFilePicked(e.target.files?.[0] ?? null)} />
        <Button variant="ghost" size="sm" type="button" onClick={() => fileRef.current?.click()} title="Attach a file" aria-label="Attach a file" className="hidden h-10 w-10 rounded-lg border border-border-subtle sm:flex">
          <Paperclip className="h-4 w-4" />
        </Button>
        <Button variant="secondary" size="sm" type="button" onClick={() => { if (value.trim()) { onSend(`@bot ${value.trim()}`); setValue(""); } }} disabled={sending || !value.trim() || readOnly} title="Ask the campus copilot in this group" className="hidden h-10 items-center gap-1 rounded-lg border border-action-primary/30 bg-action-primary/5 px-2.5 text-xs font-semibold text-action-primary disabled:opacity-40 md:inline-flex">
          <Bot className="h-3.5 w-3.5" /> Bot
        </Button>
        <Button variant="primary" size="sm" type="submit" disabled={sending || !value.trim() || readOnly} aria-label="Send message" className="h-10 w-10 rounded-lg">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </form>
  );
}
