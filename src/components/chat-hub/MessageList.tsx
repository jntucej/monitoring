"use client";

/**
 * MessageList — the center conversation surface.
 *
 * - message bubbles grouped by sender with avatars & presence
 * - date separators + unread divider
 * - reaction chips (toggle via the hover action bar)
 * - reply previews (click to jump to + highlight the referenced message)
 * - "New messages" pill + scroll-to-latest that never steals scroll
 *   position while reading history
 * - skeleton loading & empty states
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Bot, Check, Copy, MessageSquare, Paperclip, Pin, ShieldCheck, Smile, Trash2 } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@heroui/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/stores/authStore";
import { useToast } from "@/components/ui/toast";
import { EmojiPicker } from "./EmojiPicker";
import { ReactionParticipants } from "./ReactionParticipants";
import { MobileMessageMenu } from "./MobileMessageMenu";
import type { GroupPrefs, HubGroup, HubMessage, Reaction } from "@/hooks/useChatHub";

function dayKey(iso: string): string {
  return new Date(iso).toDateString();
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yest.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

export function MessageList({
  group,
  messages,
  reactions,
  prefs,
  onReact,
  onReply,
  onJumpTo,
  currentUserId,
}: {
  group: HubGroup;
  messages: HubMessage[];
  reactions: Record<string, Reaction[]>;
  prefs: GroupPrefs | null;
  onReact: (messageId: string, emoji: string) => void;
  onReply: (message: HubMessage) => void;
  onJumpTo: (messageId: string) => void;
  currentUserId: string | null;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [newMsgs, setNewMsgs] = useState(false);
  const [pinned, setPinned] = useState<HubMessage[]>([]);
  const atBottomRef = useRef(true);
  const prevLen = useRef(messages.length);
  const toast = useToast();

  // Reaction dialogs (desktop hover bar + mobile tap).
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [emojiPickerMsgId, setEmojiPickerMsgId] = useState<string | null>(null);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [participantsMsgId, setParticipantsMsgId] = useState<string | null>(null);
  const [participantsEmoji, setParticipantsEmoji] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMenuMsgId, setMobileMenuMsgId] = useState<string | null>(null);

  // Track pinned/announcement cards for the pinned strip (read-only view of
  // circular_card/approval_card rows; the "Noted" button lives on the bubble).
  useEffect(() => {
    setPinned(messages.filter((m) => ["circular_card", "approval_card"].includes(m.message_type) || m.metadata?.official));
  }, [messages]);

  // New-message pill: only when the user is reading history (not at bottom).
  useEffect(() => {
    const grew = messages.length > prevLen.current;
    prevLen.current = messages.length;
    if (grew && !atBottomRef.current) setNewMsgs(true);
  }, [messages]);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    atBottomRef.current = atBottom;
    if (atBottom) setNewMsgs(false);
  }, []);

  const scrollToLatest = useCallback(
    (smooth = true) => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
      setNewMsgs(false);
    },
    [],
  );

  useEffect(() => {
    // Fresh load for a group: jump to bottom immediately (no animation).
    scrollToLatest(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.slug]);

  // Jump-to + temporary highlight (for reply navigation).
  useEffect(() => {
    const handler = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const el = scrollRef.current?.querySelector<HTMLElement>(`[data-msg="${id}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("chat-jump-highlight");
        window.setTimeout(() => el.classList.remove("chat-jump-highlight"), 1600);
      }
    };
    window.addEventListener("chat:jump-to", handler);
    return () => window.removeEventListener("chat:jump-to", handler);
  }, []);

  // Group consecutive same-sender messages and compute bubble radii for clustering.
  const rendered = useMemo(() => {
    const out: {
      msg: HubMessage;
      showAvatar: boolean;
      newDay: string | null;
      isUnread: boolean;
      position: "first" | "middle" | "last" | "single";
    }[] = [];

    let lastDay = "";
    const unreadFromIndex = messages.findIndex((m) => m.metadata?._justArrived === true);

    messages.forEach((m, i) => {
      const dk = dayKey(m.created_at);
      const newDay = dk !== lastDay ? m.created_at : null;
      lastDay = dk;

      const prev = messages[i - 1];
      const next = messages[i + 1];
      
      const sameAsPrev = prev && 
        (prev.sender_id === m.sender_id || (prev.sender_kind === m.sender_kind && prev.sender_kind !== "user")) && 
        dayKey(prev.created_at) === dk && 
        !newDay;
        
      const sameAsNext = next && 
        (next.sender_id === m.sender_id || (next.sender_kind === m.sender_kind && next.sender_kind !== "user")) && 
        dayKey(next.created_at) === dk &&
        dayKey(next.created_at) === dayKey(m.created_at); // same day

      let position: "first" | "middle" | "last" | "single" = "single";
      if (sameAsPrev && sameAsNext) position = "middle";
      else if (sameAsPrev) position = "last";
      else if (sameAsNext) position = "first";

      out.push({
        msg: m,
        showAvatar: !sameAsPrev,
        newDay,
        isUnread: i > unreadFromIndex && unreadFromIndex >= 0,
        position
      });
    });
    return out;
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="text-center">
          <MessageSquare className="mx-auto h-6 w-6 text-text-muted" />
          <p className="mt-2 text-sm font-medium text-text-secondary">
            {group.announcement_only ? "This space is announcement-only" : "No messages yet"}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-text-muted">
            {group.announcement_only
              ? "Official circulars and announcements will appear here."
              : "Say hello, or type '@bot <question>' to ask the campus copilot."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {pinned.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto border-b border-border-subtle bg-bg-base/80 px-4 py-1.5 backdrop-blur">
          <Pin className="h-3 w-3 shrink-0 text-text-muted" />
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-text-muted">Pinned</span>
          {pinned.slice(0, 4).map((p) => (
            <Button key={p.id} variant="secondary" size="sm" type="button" onClick={() => onJumpTo(p.id!)} title={p.body} className="shrink-0 truncate rounded-full px-2.5 py-0.5 text-[11px] text-text-secondary">
              {p.body.slice(0, 40)}
            </Button>
          ))}
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-3"
        role="log"
        aria-live="polite"
        aria-label={`Messages in ${group.name}`}
      >
        {rendered.map(({ msg: m, showAvatar, newDay, isUnread, position }, idx) => (
          <div key={m.id ?? `${m.created_at}-${idx}`}>
            {newDay && (
              <div className="my-3 flex items-center gap-3" role="separator" aria-label={dayLabel(newDay)}>
                <span className="h-px flex-1 bg-border-subtle" />
                <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 text-[10px] font-medium text-text-muted">
                  {dayLabel(newDay)}
                </span>
                <span className="h-px flex-1 bg-border-subtle" />
              </div>
            )}
            {isUnread && (
              <div className="my-2 flex items-center gap-2" role="separator" aria-label="Unread messages">
                <span className="h-px flex-1 bg-action-primary/30" />
                <span className="rounded-full bg-action-primary/10 px-2 py-0.5 text-[10px] font-semibold text-action-primary">
                  Unread
                </span>
                <span className="h-px flex-1 bg-action-primary/30" />
              </div>
            )}
            <MessageRow
              m={m}
              group={group}
              showAvatar={showAvatar}
              position={position}
              reactions={m.id ? reactions[m.id] ?? [] : []}
              currentUserId={currentUserId}
              onReact={(emoji) => m.id && onReact(m.id, emoji)}
              onReply={() => onReply(m)}
              onJumpTo={onJumpTo}
              openEmojiPicker={(emoji) => {
                if (!m.id) return;
                setEmojiPickerMsgId(m.id);
                setEmojiPickerOpen(true);
              }}
              openParticipants={(emoji) => {
                if (!m.id) return;
                setParticipantsMsgId(m.id);
                setParticipantsEmoji(emoji);
                setParticipantsOpen(true);
              }}
              openMobileMenu={() => {
                if (!m.id) return;
                setMobileMenuMsgId(m.id);
                setMobileMenuOpen(true);
              }}
              onCopy={() => {
                if (!m.id) return;
                navigator.clipboard.writeText(m.body).catch(() => {});
                void toast.addToast({ message: "Message copied", variant: "info", duration: 1500 });
              }}
              onDelete={() => {
                if (!m.id) return;
                if (window.confirm("Recall this message?")) {
                  void fetch(`/api/chat/messages/${encodeURIComponent(m.id)}/recall`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${useAuthStore.getState().token}` },
                    body: JSON.stringify({ reason: "Recalled by sender" }),
                  }).then(() => window.dispatchEvent(new CustomEvent("chat:refresh-messages")));
                }
              }}
            />
          </div>
        ))}
        {/* keep the tail anchored so the new-message pill has an offset parent */}
        <div className="h-1" />
      </div>

      {newMsgs && (
        <Button variant="primary" size="sm" type="button" onClick={() => scrollToLatest(true)} className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-action-primary px-3 py-1.5 text-[11px] font-semibold text-white shadow-md hover:opacity-90">
          <ArrowDown className="h-3 w-3" /> New messages
        </Button>
      )}

      {/* Emoji picker (desktop hover bar / mobile reaction open) */}
      {emojiPickerOpen && emojiPickerMsgId && (
        <EmojiPicker
          isOpen
          onClose={() => setEmojiPickerOpen(false)}
          onPick={(emoji) => {
            void onReact(emojiPickerMsgId, emoji);
            setEmojiPickerOpen(false);
          }}
          selectedEmoji={
            reactions[emojiPickerMsgId]?.find((r) => r.reacted_by_me)?.emoji ?? undefined
          }
        />
      )}

      {/* Reaction participant list */}
      {participantsOpen && participantsMsgId && (
        <ReactionParticipants
          isOpen
          onClose={() => setParticipantsOpen(false)}
          emoji={participantsEmoji}
          count={reactions[participantsMsgId]?.find((r) => r.emoji === participantsEmoji)?.count ?? 0}
          participants={reactions[participantsMsgId]?.flatMap((r) =>
            r.emoji === participantsEmoji ? (r.user_ids ?? []) : []
          ) ?? []}
          currentUserId={currentUserId}
        />
      )}

      {/* Mobile contextual action menu (bottom sheet) */}
      {mobileMenuOpen && mobileMenuMsgId && (
        <MobileMessageMenu
          isOpen
          onClose={() => setMobileMenuOpen(false)}
          message={messages.find((x) => x.id === mobileMenuMsgId)?.body ?? ""}
          messageId={mobileMenuMsgId}
          onReact={(emoji) => {
            void onReact(mobileMenuMsgId, emoji);
            setMobileMenuOpen(false);
          }}
          onReply={() => {
            const m = messages.find((x) => x.id === mobileMenuMsgId);
            if (m) {
              onReply(m);
              setMobileMenuOpen(false);
            }
          }}
          onCopy={() => {
            const m = messages.find((x) => x.id === mobileMenuMsgId);
            if (m) {
              navigator.clipboard.writeText(m.body).catch(() => {});
              void toast.addToast({
                message: "Message copied",
                variant: "info",
                duration: 1500,
              });
            }
            setMobileMenuOpen(false);
          }}
          onDelete={() => {
            const m = messages.find((x) => x.id === mobileMenuMsgId);
            if (!m?.id) return;
            if (window.confirm("Recall this message?")) {
              void fetch(`/api/chat/messages/${encodeURIComponent(m.id)}/recall`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${useAuthStore.getState().token}`,
                },
                body: JSON.stringify({ reason: "Recalled by sender" }),
              }).then(() => {
                window.dispatchEvent(new CustomEvent("chat:refresh-messages"));
                setMobileMenuOpen(false);
              });
            }
          }}
          isOwn={
            messages.find((x) => x.id === mobileMenuMsgId)?.sender_kind === "user"
          }
          isRecalled={
            Boolean(
              messages.find((x) => x.id === mobileMenuMsgId)?.deleted_at ||
                messages.find((x) => x.id === mobileMenuMsgId)?.recalled_at
            )
          }
        />
      )}
    </div>
  );
}

function MessageRow({
  m,
  group,
  showAvatar,
  position,
  reactions,
  currentUserId,
  onReact,
  onReply,
  onJumpTo,
  openEmojiPicker,
  openParticipants,
  onCopy,
  onDelete,
}: {
  m: HubMessage;
  group: HubGroup;
  showAvatar: boolean;
  position: "first" | "middle" | "last" | "single";
  reactions: Reaction[];
  currentUserId: string | null;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onJumpTo: (id: string) => void;
  openEmojiPicker: (emoji: string) => void;
  openParticipants: (emoji: string) => void;
  openMobileMenu: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const isSystem = m.sender_kind === "system";
  const isAgent = m.sender_kind === "agent";
  const isOwn = m.sender_id === currentUserId && m.sender_kind === "user";
  const isOfficial = isAgent || m.metadata?.official === true || ["circular_card", "approval_card"].includes(m.message_type);
  const isRecalled = Boolean(m.deleted_at || m.recalled_at);
  const replyTo = typeof m.metadata?.reply_to === "string" ? m.metadata.reply_to : null;
  const replyPreview = m.metadata?.reply_preview as { name?: string; body?: string } | undefined;

  // Bubble radii logic: first/middle/last/single.
  const radii = useMemo(() => {
    const base = "1.1rem";
    const flat = "0.2rem";
    if (isOwn) {
      if (position === "first") return `${base} ${base} ${flat} ${base}`;
      if (position === "middle") return `${base} ${flat} ${flat} ${base}`;
      if (position === "last") return `${base} ${flat} ${base} ${base}`;
      return `${base} ${base} ${base} ${base}`;
    }
    if (position === "first") return `${base} ${base} ${base} ${flat}`;
    if (position === "middle") return `${flat} ${base} ${base} ${flat}`;
    if (position === "last") return `${flat} ${base} ${base} ${base}`;
    return `${base} ${base} ${base} ${base}`;
  }, [isOwn, position]);

  if (isSystem) {
    return (
      <div className="my-2 flex justify-center" data-msg={m.id}>
        <span className="rounded-full bg-bg-elevated px-3 py-1 text-[10px] text-text-muted">{m.body}</span>
      </div>
    );
  }

  return (
    <div
      data-msg={m.id}
      className={`group/msg relative flex gap-2.5 py-0.5 transition-colors ${showAvatar ? "mt-2.5" : ""} ${isOwn ? "flex-row-reverse" : ""}`}
    >
      <div className="flex w-9 shrink-0 flex-col items-center">
        {showAvatar ? (
          <Avatar className="h-9 w-9">
            <AvatarImage src={undefined} alt={m.sender_name ?? "Member"} />
            <AvatarFallback>{(m.sender_name ?? "Member").slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
        ) : (
          <span className="block w-fit text-[9px] tabular-nums text-text-muted/70 opacity-0 transition-opacity group-hover/msg:opacity-100">
            {timeLabel(m.created_at)}
          </span>
        )}
      </div>

      <div className={`min-w-0 flex-1 flex flex-col ${isOwn ? "items-end" : "items-start"}`}>
        {showAvatar && (
          <div className={`flex items-baseline gap-2 mb-0.5 ${isOwn ? "flex-row-reverse" : ""}`}>
            <span className={`text-[12px] font-semibold ${isAgent ? "text-action-primary" : "text-text-primary"}`}>
              {m.sender_name ?? (isAgent ? "Campus Copilot" : "Member")}
            </span>
            {isOfficial && (
              <Badge variant="success" className="px-1.5 py-0 text-[9px] text-action-primary">
                Official
              </Badge>
            )}
            <span className="text-[10px] tabular-nums text-text-muted">{timeLabel(m.created_at)}</span>
          </div>
        )}

        <div className={`max-w-[85%] md:max-w-[70%] flex flex-col ${isOwn ? "items-end" : "items-start"}`}>
          {replyPreview && (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => replyTo && onJumpTo(replyTo)}
              className={`mb-1 flex w-fit items-center gap-2 rounded-md border-l-2 border-action-primary/40 bg-bg-elevated px-2 py-1 text-left text-[11px] text-text-muted hover:bg-bg-elevated/70`}
            >
              <span className="font-medium text-text-secondary">{replyPreview.name}</span>
              <span className="max-w-[220px] truncate">{replyPreview.body}</span>
            </Button>
          )}

          <div
            className={`relative w-fit rounded-2xl px-3 py-2 text-[13.5px] leading-relaxed transition-all shadow-sm ${
              isOwn
                ? "bg-action-primary text-white"
                : "bg-bg-surface border border-border-subtle text-text-primary"
            } ${isRecalled ? "italic opacity-60" : ""}`}
            style={{ borderRadius: radii }}
          >
            <p className={isRecalled ? "line-through" : ""}>
              {isRecalled ? (m.deleted_at ? "Message removed" : "Message recalled") : m.body}
            </p>

            {/* Noted acknowledgement on circular/approval cards */}
            {["circular_card", "approval_card"].includes(m.message_type) && !isRecalled && (
              <div className="mt-2 border-t border-white/20 pt-1.5">
                {m.noted_at ? (
                  <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${isOwn ? "text-white" : "text-emerald-600 dark:text-emerald-400"}`}>
                    <Check className="h-3 w-3" /> Noted
                  </span>
                ) : (
                  m.id && (
                    <Button
                      variant={isOwn ? "secondary" : "primary"}
                      size="sm"
                      type="button"
                      onClick={() =>
                        void fetch(`/api/chat/messages/${m.id}/noted`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json", Authorization: `Bearer ${useAuthStore.getState().token}` },
                          body: "{}",
                        }).then(() => window.dispatchEvent(new CustomEvent("chat:refresh-messages")))
                      }
                      className="h-6 px-2 py-0 text-[10px] font-bold"
                    >
                      Mark Noted
                    </Button>
                  )
                )}
              </div>
            )}
          </div>

          {/* Attachment chips / Inline Images */}
          {Array.isArray(m.metadata?.attachments) && m.metadata.attachments.length > 0 && (
            <div className={`mt-1.5 flex flex-wrap gap-1.5 ${isOwn ? "justify-end" : "justify-start"}`}>
              {(m.metadata.attachments as Array<{ name: string; size?: number; url?: string; type?: string }>).map(
                (a, i) => {
                  const isImg = a.type?.startsWith("image/") || /\.(jpg|jpeg|png|gif|webp)$/i.test(a.name);
                  if (isImg && a.url) {
                    return (
                      <div key={i} className="relative overflow-hidden rounded-xl border border-border-subtle bg-bg-base shadow-sm transition-transform duration-150 hover:scale-[1.02] active:scale-[0.99]">
                        <img
                          src={a.url}
                          alt={a.name}
                          className="max-h-80 w-auto min-w-[120px] object-cover cursor-zoom-in"
                          loading="lazy"
                          onClick={() => window.open(a.url, "_blank")}
                        />
                        {a.size != null && (
                          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9px] text-white backdrop-blur-sm">
                            {a.name.slice(0, 16)}...
                          </span>
                        )}
                      </div>
                    );
                  }
                  return (
                    <a
                      key={i}
                      href={a.url ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      className={`flex items-center gap-1.5 rounded-lg border border-border-subtle px-2.5 py-1.5 text-xs transition-all duration-150 hover:scale-[1.03] hover:shadow-sm ${
                        isOwn
                          ? "bg-white/10 text-white border-white/20 hover:bg-white/20"
                          : "bg-bg-base text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                      }`}
                    >
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="max-w-[140px] truncate">{a.name}</span>
                      {a.size != null && (
                        <span className="opacity-70">{(a.size / 1024 / 1024).toFixed(1)} MB</span>
                      )}
                    </a>
                  );
                },
              )}
            </div>
          )}

          {/* Reaction chips */}
          {reactions.length > 0 && (
            <div className={`mt-1.5 flex flex-wrap items-center gap-1 ${isOwn ? "justify-end" : "justify-start"}`}>
              {reactions.map((r) => (
                <Button
                  key={r.emoji}
                  variant="secondary"
                  size="sm"
                  onClick={() => onReact(r.emoji)}
                  onClickCapture={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (e.clientX > rect.left + rect.width * 0.62) {
                      e.preventDefault();
                      openParticipants(r.emoji);
                    }
                  }}
                  aria-pressed={r.reacted_by_me}
                  title={r.reacted_by_me ? "Remove your reaction" : "React"}
                  className={`h-6 min-w-[1.75rem] rounded-full px-1.5 py-0 text-[11px] transition-all duration-150 hover:scale-110 border ${
                    r.reacted_by_me
                      ? "bg-action-primary/15 border-action-primary/40 text-action-primary shadow-sm"
                      : "border-border-subtle bg-bg-elevated/50 hover:border-border-strong"
                  }`}
                >
                  <span>{r.emoji}</span>
                  <span className="ml-0.5 tabular-nums text-[10px] font-semibold">{r.count}</span>
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Hover action bar */}
      <div className={`absolute -top-3 z-10 hidden items-center gap-0.5 rounded-lg border border-border-subtle bg-bg-surface p-0.5 shadow-md md:group-hover/msg:flex ${isOwn ? "right-[100%] mr-2" : "left-[100%] ml-2"}`}>
        <QuickReactions onPick={openEmojiPicker} />
        <Button variant="ghost" size="sm" type="button" onClick={() => openEmojiPicker("")} title="More reactions" className="h-7 w-7"><Smile className="h-4 w-4" /></Button>
        <Button variant="ghost" size="sm" type="button" onClick={onReply} title="Reply" className="h-7 w-7">↩</Button>
        <Button variant="ghost" size="sm" type="button" onClick={onCopy} title="Copy" className="h-7 w-7"><Copy className="h-4 w-4" /></Button>
        {isOwn && !isRecalled && (
          <Button variant="danger" size="sm" type="button" onClick={onDelete} title="Recall" className="h-7 w-7 text-action-danger"><Trash2 className="h-4 w-4" /></Button>
        )}
      </div>
    </div>
  );
}

function QuickReactions({ onPick }: { onPick: (emoji: string) => void }) {
  const quick = ["👍", "❤️", "😂", "🙏"];
  return (
    <span className="flex items-center gap-0.5 border-r border-border-subtle pr-0.5">
      {quick.map((e) => (
        <Button variant="ghost" size="sm" key={e} type="button" onClick={() => onPick(e)} title={`React ${e}`} className="h-7 w-6 rounded text-[13px]">
          {e}
        </Button>
      ))}
    </span>
  );
}

// (useAuthStore is imported at the top; the Noted button uses it directly.)
