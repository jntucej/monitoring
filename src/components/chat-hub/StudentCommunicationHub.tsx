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
import { ArrowLeft, Bell, ChevronRight, Info, Search } from "lucide-react";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { useChatHub, type HubMessage } from "@/hooks/useChatHub";
import { useAuthStore } from "@/stores/authStore";
import { STICKERS, type Sticker } from "@/components/chat/stickers";
import { ConversationSidebar, GroupAvatar } from "./ConversationSidebar";
import { MessageList } from "./MessageList";
import { MessageComposer } from "./MessageComposer";
import { GroupInformationPanel } from "./GroupInformationPanel";
import { GroupNotificationSettings } from "./GroupNotificationSettings";
import { NotificationCenter } from "@/components/shared/NotificationCenter";

export function StudentCommunicationHub() {
  const hub = useChatHub();
  const currentUserId = useAuthStore((s) => s.user?.id ?? null);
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

  const sharedMedia = useMemo(() => {
    const items: Array<{ id: string; name: string; size?: number; url?: string; sender_name?: string; created_at?: string }> = [];
    for (const m of hub.messages) {
      const attachments = m.metadata?.attachments;
      if (!Array.isArray(attachments)) continue;
      for (const a of attachments) {
        if (a?.name) items.push({
          id: `${m.id ?? m.created_at}-${a.name}`,
          name: a.name,
          size: typeof a.size === "number" ? a.size : undefined,
          url: typeof a.url === "string" ? a.url : undefined,
          sender_name: m.sender_name ?? undefined,
          created_at: m.created_at,
        });
      }
    }
    return items;
  }, [hub.messages]);

  const jumpTo = useCallback((id: string) => {
    window.dispatchEvent(new CustomEvent("chat:jump-to", { detail: id }));
  }, []);

  const handleSend = useCallback(
    (text: string, opts?: { replyTo?: string }, file?: File) => {
      void hub.send(text, {
        ...(opts?.replyTo ? { replyTo: opts.replyTo } : {}),
        metadata: opts?.replyTo ? { reply_preview: { name: replyTo?.sender_name ?? "", body: replyTo?.body ?? "" } } : undefined,
      }, file);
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
          <div className="mb-4 px-1 flex items-center justify-between">
             <h1 className="text-sm font-bold text-text-primary tracking-tight">Messages</h1>
             <div className={`h-2 w-2 rounded-full ${hub.connectionStatus === "connected" ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} title={hub.connectionStatus === "connected" ? "Live connection active" : "Disconnected — reconnecting…"} />
          </div>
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
            onSetPrefs={(p) => void hub.setNotificationPrefs(p)}
          />
        </aside>

        <main className={`min-w-0 flex-1 flex-col ${group ? "flex" : "hidden lg:flex"}`}>
          {group ? (
            <>
              <header className="flex items-center gap-2 border-b border-border-subtle bg-bg-surface px-3 py-2.5 sm:px-4">
                <GroupAvatar group={group} size={32} />
                <Button variant="ghost" size="sm" type="button" onClick={() => hub.openGroup(null)} aria-label="Back to conversations" className="lg:hidden">
                  <ArrowLeft className="h-4 w-4" />
                </Button>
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
                  {hub.connectionStatus !== "connected" && (
                    <div className="flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                      {hub.connectionStatus === "connecting" ? "Connecting..." : "Offline"}
                    </div>
                  )}
                  <GroupNotificationSettings group={group} prefs={hub.prefs} onChange={(p) => void hub.setNotificationPrefs(p)} />
                  <NotificationCenter compact pollMs={30_000} />
                  <Button variant="ghost" size="sm" type="button" onClick={() => setInfoOpen((o) => !o)} aria-expanded={infoOpen} aria-label="Group information" className={`${infoOpen ? "bg-bg-elevated text-text-primary" : "text-text-muted"}`}>
                    <Info className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" type="button" aria-label="Search messages">
                    <Search className="h-4 w-4" />
                  </Button>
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
                currentUserId={currentUserId}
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
              sharedMedia={sharedMedia}
              onSetPrefs={(p) => void hub.setNotificationPrefs(p)}
            />
          </aside>
        )}
      </div>

      {/* Mobile bottom-sheet group info */}
      {group && infoOpen && (
        <Drawer
          isOpen={infoOpen}
          onClose={() => setInfoOpen(false)}
          placement="bottom"
          title={`Information for ${group.name}`}
        >
          <GroupInformationPanel
            group={group}
            members={hub.members}
            prefs={hub.prefs}
            announcements={announcements}
            sharedMedia={sharedMedia}
            onClose={() => setInfoOpen(false)}
            onSetPrefs={(p) => void hub.setNotificationPrefs(p)}
          />
        </Drawer>
      )}
    </div>
  );
}
