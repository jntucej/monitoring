"use client";

/**
 * useChatHub — the single data layer for the Student Communication Hub.
 *
 * Owns the groups list, the active conversation's messages, reactions,
 * per-group notification preferences and the SSE live connection, and
 * exposes imperative actions (send, react, reply, setPrefs) so the UI
 * components stay presentational.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { useToast } from "@/components/ui/toast";

// ── Types (mirror /api/chat/groups response) ────────────────────────────────
export type GroupCategory = "class" | "department" | "global";
export type NotificationMode = "all" | "highlights" | "silent";

export interface HubGroup {
  id: string;
  slug: string;
  name: string;
  category: GroupCategory;
  group_type: string;
  scope_key: string | null;
  description: string | null;
  department_code: string | null;
  announcement_only: boolean;
  member_role: string;
  member_count: number;
  online_member_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  unread_count: number;
  unnoted_count: number;
  notification_mode: NotificationMode;
  mute_until: string | null;
  mention_policy: "notify" | "silent";
  effective_notification_mode: NotificationMode;
  muted: boolean;
}

export interface HubMessage {
  id?: string;
  sender_kind: "user" | "agent" | "system";
  message_type: string;
  body: string;
  ref_kind: string | null;
  ref_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  sender_name: string | null;
  sender_role: string | null;
  sender_id?: string | null;
  noted_at: string | null;
  deleted_at?: string | null;
  recalled_at?: string | null;
}

export interface Reaction {
  emoji: string;
  count: number;
  user_ids?: string[];
  reacted_by_me: boolean;
}

export interface GroupMember {
  user_id: string;
  name: string | null;
  role: string;
  handle: string | null;
  member_role: string;
  online: boolean;
}

export interface GroupPrefs {
  notification_mode: NotificationMode;
  mute_until: string | null;
  mention_policy: "notify" | "silent";
  muted_now: boolean;
  effective_mode: NotificationMode;
}

const CATEGORY_ORDER: Record<GroupCategory, number> = { class: 0, department: 1, global: 2 };

function groupTimeKey(g: HubGroup): number {
  // Unread first, then recency, then category, then name.
  const unread = g.unread_count > 0 ? 0 : 1;
  const last = g.last_message_at ? 0 : 1;
  return unread * 1_000_000_000_000 + last * 1_000_000 + (CATEGORY_ORDER[g.category] ?? 9) * 1000 - (Date.parse(g.last_message_at ?? "1970-01-01") % 1_000_000);
}

export function useChatHub() {
  const token = useAuthStore((s) => s.token) ?? "";
  const toast = useToast();
  const [groups, setGroups] = useState<HubGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [messages, setMessages] = useState<HubMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [reactions, setReactions] = useState<Record<string, Reaction[]>>({});
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [prefs, setPrefs] = useState<GroupPrefs | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"connected" | "connecting" | "disconnected">("disconnected");
  const esRef = useRef<EventSource | null>(null);
  const seenIds = useRef<Set<string>>(new Set());
  const activeSlugRef = useRef<string | null>(null);

  const activeGroup = activeSlugRef.current
    ? groups.find((g) => g.slug === activeSlugRef.current) ?? null
    : null;

  // ── Groups ───────────────────────────────────────────────────────────────
  const loadGroups = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const t = useAuthStore.getState().token;
      const res = await fetch("/api/chat/groups", { headers: { Authorization: `Bearer ${t}` } });
      const body = await res.json();
      const list = (body?.data?.groups ?? []) as HubGroup[];
      // Client-side ordering: unread > recent > category > name (the API
      // already sorts by last message; this adds unread priority + category).
      list.sort((a, b) => groupTimeKey(a) - groupTimeKey(b));
      setGroups(list);
      if (activeSlugRef.current === null && list.length > 0) {
        activeSlugRef.current = list[0].slug;
      }
      if (activeSlugRef.current && !list.some((g) => g.slug === activeSlugRef.current)) {
        activeSlugRef.current = list[0]?.slug ?? null;
      }
    } catch {
      setLoadError("Unable to load your groups. Check your connection and retry.");
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Messages for the active group ────────────────────────────────────────
  const loadMessages = useCallback(async (slug: string) => {
    activeSlugRef.current = slug;
    seenIds.current = new Set();
    setReactions({});
    setMessages([]);
    try {
      const t = useAuthStore.getState().token;
      const res = await fetch(`/api/chat/groups/${encodeURIComponent(slug)}/messages`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      const body = await res.json();
      const list = ((body?.data?.messages ?? []) as HubMessage[]).reverse();
      list.forEach((m) => m.id && seenIds.current.add(m.id));
      setMessages(list);
      // Per-group preferences (the hub's single source of truth).
      const pRes = await fetch(`/api/chat/groups/${encodeURIComponent(slug)}/notifications`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      const pBody = await pRes.json();
      setPrefs(pBody?.data ?? null);
      // Member directory.
      const mRes = await fetch(`/api/chat/groups/${encodeURIComponent(slug)}/members`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      const mBody = await mRes.json().catch(() => null);
      setMembers(mBody?.data?.members ?? []);
    } catch {
      setMessages([]);
      setMembers([]);
      setPrefs(null);
    }
  }, []);

  // ── SSE live channel (deduped by message id; scoped to active group) ─────
  useEffect(() => {
    const slug = activeSlugRef.current;
    if (!slug) return;
    const t = useAuthStore.getState().token;
    if (!t) return;
    const es = new EventSource(`/api/chat/groups/${encodeURIComponent(slug)}/stream`, { withCredentials: true });
    esRef.current = es;

    setConnectionStatus("connecting");
    es.onopen = () => setConnectionStatus("connected");
    es.onerror = () => setConnectionStatus("disconnected");

    const onMessage = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as HubMessage;
        if (!data.id || seenIds.current.has(data.id)) return; // reconnect dedupe
        seenIds.current.add(data.id);
        setMessages((prev) => [...prev, data]);
        setGroups((prev) =>
          prev.map((g) =>
            g.slug === slug
              ? { ...g, last_message_at: data.created_at, last_message_preview: data.body.slice(0, 80), unread_count: g.unread_count }
              : g,
          ),
        );
        // Mention toast: fire once per incoming message that @-mentions the
        // logged-in user. Self-mentions never notify.
        const me = useAuthStore.getState().user;
        const meName = me?.name ?? me?.uniqueId ?? "";
        if (
          me &&
          data.sender_id !== me.id &&
          data.body.includes(`@${meName.replace(/\s/g, "")}`) &&
          toast
        ) {
          void toast.addToast({
            message: `${data.sender_name ?? "Someone"} mentioned you`,
            title: data.body.slice(0, 60),
            variant: "info",
            duration: 5000,
          });
        }
      } catch {}
    };
    const onReaction = (ev: MessageEvent) => {
      try {
        const { items } = JSON.parse(ev.data) as { items: Array<{ message_id: string; emoji: string; count: number; reacted_by_me: boolean }> };
        setReactions((prev) => {
          const next = { ...prev };
          for (const it of items) {
            const key = it.message_id;
            const others = (next[key] ?? []).filter((r) => r.emoji !== it.emoji);
            next[key] = [...others, { emoji: it.emoji, count: it.count, user_ids: [], reacted_by_me: it.reacted_by_me }];
          }
          return next;
        });
      } catch {}
    };
    const onSnapshot = (ev: MessageEvent) => {
      try {
        const { messages: snap } = JSON.parse(ev.data) as { messages: HubMessage[] };
        const ids = new Set<string>();
        snap.forEach((m) => m.id && ids.add(m.id));
        setMessages((prev) => {
          // Merge: keep local optimistic rows, add snapshot rows not seen yet.
          const localIds = new Set(prev.map((m) => m.id).filter(Boolean));
          const fresh = snap.filter((m) => m.id && !localIds.has(m.id)).reverse();
          return [...fresh, ...prev];
        });
        snap.forEach((m) => m.id && seenIds.current.add(m.id));
      } catch {}
    };
    es.addEventListener("message", onMessage);
    es.addEventListener("reactions", onReaction);
    es.addEventListener("snapshot", onSnapshot);
    return () => {
      es.close();
      esRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroup?.slug]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  // ── Actions ──────────────────────────────────────────────────────────────
  const send = useCallback(
    async (
      text: string,
      opts?: { type?: string; metadata?: Record<string, unknown>; replyTo?: string },
      file?: File,
    ) => {
      const slug = activeSlugRef.current;
      if (!slug || !text.trim() || sending) return;
      setSending(true);
      const metadata: Record<string, unknown> = { ...(opts?.metadata ?? {}) };
      if (opts?.replyTo) {
        metadata.reply_to = opts.replyTo;
      }
      if (file) {
        metadata.attachments = [{ name: file.name, size: file.size, type: file.type }];
      }

      // ── Optimistic Update ────────────────────────────────────────────────
      const optimisticId = `opt-${Date.now()}`;
      const user = useAuthStore.getState().user;
      const optimisticMsg: HubMessage = {
        id: optimisticId,
        sender_kind: "user",
        message_type: opts?.replyTo ? "reply" : (opts?.type ?? "text"),
        body: text.trim(),
        ref_kind: null,
        ref_id: null,
        metadata,
        created_at: new Date().toISOString(),
        sender_name: user?.name ?? "Me",
        sender_role: user?.role ?? "student",
        sender_id: user?.id,
        noted_at: null,
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      // ─────────────────────────────────────────────────────────────────────

      try {
        const t = useAuthStore.getState().token;
        const res = await fetch(`/api/chat/groups/${encodeURIComponent(slug)}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
          body: JSON.stringify({
            body: text.trim(),
            message_type: optimisticMsg.message_type,
            metadata,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        const userMsg = body?.data?.message as HubMessage | undefined;
        const agentMsg = body?.data?.agent_reply as HubMessage | undefined;
        
        setMessages((prev) => {
          // Replace the optimistic message with the real one.
          const filtered = prev.filter((m) => m.id !== optimisticId);
          let next = userMsg ? [...filtered, userMsg] : filtered;
          if (userMsg?.id) seenIds.current.add(userMsg.id);
          if (agentMsg) next = [...next, agentMsg];
          if (agentMsg?.id) seenIds.current.add(agentMsg.id);
          return next;
        });
      } catch (err) {
        // Rollback on failure.
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        void toast?.addToast({
          message: "Failed to send message. Please try again.",
          variant: "danger",
        });
      } finally {
        setSending(false);
      }
    },
    [sending, toast],
  );

  const toggleReaction = useCallback(async (messageId: string, emoji: string) => {
    const t = useAuthStore.getState().token;
    // Optimistic flip so the UI feels instant; server is the source of truth.
    setReactions((prev) => {
      const next = { ...prev };
      const current = next[messageId] ?? [];
      const existing = current.find((r) => r.emoji === emoji);
      let updated: Reaction[];
      if (existing) {
        updated = existing.reacted_by_me
          ? current.map((r) =>
              r.emoji === emoji
                ? { ...r, count: Math.max(0, r.count - 1), reacted_by_me: false }
                : r,
            )
          : current.map((r) =>
              r.emoji === emoji ? { ...r, count: r.count + 1, reacted_by_me: true } : r,
            );
      } else {
        updated = [...current, { emoji, count: 1, reacted_by_me: true }];
      }
      next[messageId] = updated.filter((r) => r.count > 0 || r.reacted_by_me);
      return next;
    });
    try {
      const res = await fetch(`/api/chat/messages/${encodeURIComponent(messageId)}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({ emoji }),
      });
      if (!res.ok) {
        // Rollback on server rejection.
        setReactions((prev) => {
          const next = { ...prev };
          delete next[messageId];
          return next;
        });
        return;
      }
      const body = await res.json();
      const items: Reaction[] = body?.data?.reactions ?? [];
      setReactions((prev) => {
        const next = { ...prev };
        next[messageId] = items;
        return next;
      });
    } catch {
      setReactions((prev) => {
        const next = { ...prev };
        delete next[messageId];
        return next;
      });
    }
  }, []);

  const openGroup = useCallback((slug: string | null) => {
    activeSlugRef.current = slug ?? null;
    if (slug) void loadMessages(slug);
    else {
      setMessages([]);
      setReactions({});
      setMembers([]);
      setPrefs(null);
    }
  }, [loadMessages]);

  const setNotificationPrefs = useCallback(
    async (patch: { notification_mode?: NotificationMode; mute_until?: string | null; mention_policy?: "notify" | "silent" }) => {
      const slug = activeSlugRef.current;
      if (!slug) return;
      const t = useAuthStore.getState().token;
      try {
        const res = await fetch(`/api/chat/groups/${encodeURIComponent(slug)}/notifications`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
          body: JSON.stringify(patch),
        });
        const body = await res.json();
        const next = body?.data as GroupPrefs | undefined;
        if (next) setPrefs(next);
        setGroups((prev) =>
          prev.map((g) =>
            g.slug === slug && next
              ? {
                  ...g,
                  notification_mode: next.notification_mode,
                  mute_until: next.mute_until,
                  mention_policy: next.mention_policy,
                  effective_notification_mode: next.effective_mode,
                  muted: next.muted_now,
                }
              : g,
          ),
        );
      } catch {}
    },
    [],
  );

  const markRead = useCallback(async () => {
    const slug = activeSlugRef.current;
    if (!slug) return;
    // Opening the conversation already updated last_read_at on the GET; just
    // clear the local unread badge so it reflects read state immediately.
    setGroups((prev) => prev.map((g) => (g.slug === slug ? { ...g, unread_count: 0 } : g)));
  }, []);

  return {
    // data
    groups,
    activeGroup,
    messages,
    reactions,
    members,
    prefs,
    loading,
    loadError,
    sending,
    // actions
    loadGroups,
    openGroup,
    send,
    toggleReaction,
    setNotificationPrefs,
    markRead,
    connectionStatus,
  };
}
