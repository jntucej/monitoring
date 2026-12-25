"use client";

/**
 * StudentCommunicationHub — the redesigned /chat surface for students.
 *
 * Three-panel workspace on desktop (conversation sidebar · active
 * conversation · collapsible group info) and a two-screen experience on
 * mobile (list → full-screen conversation with bottom-sheet info).
 *
 * Data + real-time behaviour live in useChatHub (SSE, dedupe, optimistic
 * reactions, per-group notification preferences against server time).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bell, ChevronRight, Info } from "lucide-react";
import { useChatHub, type HubMessage } from "@/hooks/useChatHub";
import { STICKERS, type Sticker } from "@/components/chat/stickers";
import { ConversationSidebar } from "./ConversationSidebar";
import { MessageList } from "./MessageList";
import { MessageComposer } from "./MessageComposer";
import { GroupInformationPanel } from "./GroupInformationPanel";
import { GroupNotificationSettings } from "./GroupNotificationSettings";

export function StudentCommunicationHub() {
  const hub = useChatHub();
  const [search, setSearch] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<HubMessage | null>(null);
  const group = hub.activeGroup;

  // Reset the unread badge the moment a conversation is opened (the read
  // state itself is persisted server-side by the messages GET).
  useEffect(() => {
    if (group) hub.markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group?.slug]);

  // Live "just arrived" flagging so the unread divider lands on the right
  // row while a conversation is open.
  useEffect(() => {
    const onRefresh = () => {
      hub.loadGroups();
    };
    window.addEventListener("chat:refresh-messages", onRefresh);
    return () => window.removeEventListener("chat:refresh-messages", onRefresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mentionTargets = useMemo(
    () =>
      hub.members.map((m) => ({
        id: m.user_id,
        name: m.name ?? m.handle ?? "",
        role: m.role.replace("_", " "),
      })),
    [hub.members],
  );

  const announcements = useMemo(
    () => hub.messages.filter((m) => ["circular_card", "approval_card"].includes(m.message_type)),
    [hub.messages],
  );

  const jumpTo = useCallback((id: string) => {
    window.dispatchEvent(new CustomEvent("chat:jump-to", { detail: id }));
  }, []);

  const handleSend = useCallback(
    (text: string, opts?: { replyTo?: string }) => {
      void hub.send(text, {
        ...(opts?.replyTo ? { replyTo: opts.replyTo } : {}),
        metadata: opts?.replyTo ? { reply_preview: { name: replyTo?.sender_name ?? "", body: replyTo?.body ?? "" } } : undefined,
      });
    },
    [hub, replyTo],
  );

  const handleSendSticker = useCallback(
    (s: Sticker) => {
      void hub.send(s.label, { type: "sticker", metadata: { sticker: { code: s.code, emoji: s.emoji } } });
    },
    [hub],
  );

  return (
    <div className="flex h-[calc(100dvh-2rem)] flex-col bg-bg-base text-text-primary lg:h-[calc(100dvh-4rem)]">
      {/* Desktop: three columns. Mobile: the sidebar is the first screen;
          opening a group hides it (flex-col swap) and shows the back arrow. */}
      <div className={`flex min-h-0 flex-1 flex-col lg:flex-row ${group ? "" : ""}`}>
        <aside className={`w-full shrink-0 border-r border-border-subtle bg-bg-surface p-3 lg:w-80 ${group ? "hidden lg:block" : "block"}`}>
          <ConversationSidebar
            groups={hub.groups}
            activeSlug={group?.slug ?? null}
            loading={hub.loading}
            loadError={hub.loadError}
            search={search}
            onSearch={setSearch}
            onSelect={(slug) => {
              hub.openGroup(slug);
              setReplyTo(null);
            }}
            onRetry={() => void hub.loadGroups()}
          />
        </aside>

        <main className={`min-w-0 flex-1 flex-col ${group ? "flex" : "hidden lg:flex"}`}>
          {group ? (
            <>
              <header className="flex items-center gap-2 border-b border-border-subtle bg-bg-surface px-3 py-2.5 sm:px-4">
                <button
                  type="button"
                  onClick={() => hub.openGroup(null)}
                  aria-label="Back to conversations"
                  className="rounded-lg p-1.5 text-text-muted hover:bg-bg-elevated lg:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <h1 className="truncate text-sm font-semibold text-text-primary">{group.name}</h1>
                    <span className="shrink-0 rounded-full bg-bg-elevated px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-text-muted">
                      {group.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    {group.member_count} members
                    {group.online_member_count > 0 && <> · <span className="text-emerald-600 dark:text-emerald-400">{group.online_member_count} online</span></>}
                    {group.unnoted_count > 0 && <> · {group.unnoted_count} need notation</>}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <GroupNotificationSettings group={group} prefs={hub.prefs} onChange={(p) => void hub.setNotificationPrefs(p)} />
                  <button
                    type="button"
                    onClick={() => setInfoOpen((o) => !o)}
                    aria-expanded={infoOpen}
                    aria-label="Group information"
                    className={`rounded-lg p-1.5 ${infoOpen ? "bg-bg-elevated text-text-primary" : "text-text-muted hover:bg-bg-elevated"}`}
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </div>
              </header>

              <MessageList
                group={group}
                messages={hub.messages}
                reactions={hub.reactions}
                prefs={hub.prefs}
                onReact={(id, emoji) => void hub.toggleReaction(id, emoji)}
                onReply={(m) => setReplyTo(m)}
                onJumpTo={jumpTo}
              />

              <MessageComposer
                group={group}
                sending={hub.sending}
                replyTo={replyTo}
                onClearReply={() => setReplyTo(null)}
                onSend={handleSend}
                onSendSticker={handleSendSticker}
                mentionTargets={mentionTargets}
              />
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
              <Bell className="h-5 w-5 text-text-muted" />
              <p className="text-sm font-medium text-text-secondary">Pick a conversation to start</p>
              <p className="max-w-xs text-xs text-text-muted">
                Class rooms, department spaces and the global student chat — your groups are kept in sync automatically.
              </p>
            </div>
          )}
        </main>

        {group && infoOpen && (
          <aside className="hidden w-72 shrink-0 border-l border-border-subtle bg-bg-surface lg:block" aria-label="Group information">
            <GroupInformationPanel
              group={group}
              members={hub.members}
              prefs={hub.prefs}
              announcements={announcements}
              onSetPrefs={(p) => void hub.setNotificationPrefs(p)}
            />
          </aside>
        )}
      </div>

      {/* Mobile bottom-sheet group info */}
      {group && infoOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/30 lg:hidden" role="presentation" onClick={() => setInfoOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Information for ${group.name}`}
            className="max-h-[80dvh] overflow-hidden rounded-t-2xl bg-bg-surface pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border-strong" aria-hidden />
            <div className="h-[calc(80dvh-2rem)] overflow-y-auto">
              <GroupInformationPanel
                group={group}
                members={hub.members}
                prefs={hub.prefs}
                announcements={announcements}
                onClose={() => setInfoOpen(false)}
                onSetPrefs={(p) => void hub.setNotificationPrefs(p)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
