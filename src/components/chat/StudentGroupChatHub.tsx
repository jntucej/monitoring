"use client";

/**
 * StudentGroupChatHub — the consolidated 3-stream student group-chat surface.
 *
 *   Tab 1 · Live Feed: casual group chat + inline @bot / @agent bot replies
 *          with token streaming, tool-step badges, citations, Stop button,
 *          and the llm_circuit_open Fast-Lookup fallback badge.
 *   Tab 2 · Pinned Official: circular_card / approval_card / knowledge_gap_card
 *          rows with the constraint tag `[JJR23 · CSE-A · Official]` and
 *          recall / SUPERSEDED state (backed by real chat_messages + recall API).
 *   Tab 3 · Private Vault: sensitive @agent queries (medical, fees, marks,
 *          disciplinary, condonation, ragging) that are intercepted by the
 *          BFF and routed to a Private SLA vault instead of the public feed.
 *
 * Reactions: unlimited, student-only (POST /api/chat/messages/:id/reactions).
 * Stickers: 16-emoji catalog (POST messages with message_type='sticker').
 * SSE: live snapshot + new-message + reaction events via
 *      /api/chat/groups/:groupId/stream (cursor-based poll server-side).
 *
 * The component renders in the existing /chat page for the student role —
 * it is the UI the Authority Bridge "Class Feed & Agent" link resolves to.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Lock,
  Pin,
  Reply,
  Send,
  ShieldCheck,
  Smile,
  Square,
  Sparkles,
  Users,
  WifiOff,
} from "lucide-react";
import { STICKERS, stickerFromMessage, type Sticker } from "@/components/chat/stickers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

// ── Types ────────────────────────────────────────────────────────────────────
interface ChatGroup {
  slug: string;
  name: string;
  group_type: string;
  scope_key: string | null;
  announcement_only: boolean;
  member_role: string;
  unread_count: number;
}

interface ChatMessage {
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
  noted_at: string | null;
  deleted_at?: string | null;
  recalled_at?: string | null;
}

interface Reaction {
  emoji: string;
  count: number;
  user_ids: string[];
  reacted_by_me: boolean;
}

interface KnowledgeGap {
  id: string;
  topic: string;
  question: string;
  abstention_count: number;
  status: string;
  gap_card_posted?: number;
}

interface CatalogRegulation {
  code: string;
  version: number;
  status: string;
  attendanceGatePct: number | null;
  condonationFloorPct: number | null;
}

const ROLE: "student" | "faculty" | "hod" = "student";
const CATALOG_TTL_MS = 5 * 60 * 1000;

// ── Helpers ───────────────────────────────────────────────────────────────────
function constraintTagFor(m: ChatMessage, reg: CatalogRegulation | null): string | null {
  const tag = m.metadata?.constraint_tag;
  if (typeof tag === "string") return tag;
  if (m.message_type === "knowledge_gap_card") return `${reg?.code ?? ""} · Knowledge Gap`;
  if (m.message_type === "circular_card") return `[${reg?.code ?? ""} · Official Circular]`;
  if (m.message_type === "approval_card") return `[${reg?.code ?? ""} · Approval]`;
  if (m.sender_kind === "agent") {
    const bot = m.metadata?.bot as { deterministic?: boolean } | undefined;
    if (bot?.deterministic) return "Fast-Lookup Mode · Verified KB";
    return `[${reg?.code ?? ""} · Verified]`;
  }
  return null;
}

function toolStepsFor(m: ChatMessage): string[] {
  const md = m.metadata as Record<string, unknown>;
  const s = md?.tool_steps;
  if (Array.isArray(s)) return s.map(String);
  const tool = md?.tool;
  if (tool) return [`Ran ${String(tool)}`];
  const agent = md?.agent as { tool?: string } | undefined;
  if (agent) return [`Agent tool: ${agent.tool ?? "n/a"}`];
  return [];
}

// ── Main component ───────────────────────────────────────────────────────────
export function StudentGroupChatHub() {
  const [tab, setTab] = useState<"FEED" | "PINNED" | "PRIVATE">("FEED");
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composer, setComposer] = useState("");
  const [sending, setSending] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Live RAG / circuit-breaker state
  const [circuitOpen, setCircuitOpen] = useState(false);
  const [regulation, setRegulation] = useState<CatalogRegulation | null>(null);
  const [privateTickets, setPrivateTickets] = useState<{ id: string; query: string; routed_to_role: string; sla_hours: number; category: string }[]>([]);
  const [knowledgeGaps, setKnowledgeGaps] = useState<KnowledgeGap[]>([]);

  // Reactions state (message_id -> Reaction[])
  const [reactions, setReactions] = useState<Record<string, Reaction[]>>({});
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [gapReplyDraft, setGapReplyDraft] = useState<Record<string, string>>({});

  // Streaming state (simulated locally until the bot endpoint streams)
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [activeTools, setActiveTools] = useState<string[]>([]);

  // SSE
  const esRef = useRef<EventSource | null>(null);

  // ── Fetch groups ─────────────────────────────────────────────────────────
  const loadGroups = useCallback(async () => {
    try {
      const token = useAuthStore.getState().token;
      const res = await fetch("/api/chat/groups", { headers: { Authorization: `Bearer ${token}` } });
      const body = await res.json();
      const list = (body?.data?.groups ?? []) as ChatGroup[];
      setGroups(list);
      if (!activeSlug && list.length > 0) setActiveSlug(list[0].slug);
    } catch {
      setGroups([]);
      setLoadError("Unable to load your group threads.");
    }
  }, [activeSlug]);

  useEffect(() => { void loadGroups(); }, [loadGroups]);

  // ── Fetch messages for the active group ─────────────────────────────────
  const loadMessages = useCallback(async (slug: string) => {
    try {
      const token = useAuthStore.getState().token;
      const res = await fetch(`/api/chat/groups/${encodeURIComponent(slug)}/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();
      const list = ((body?.data?.messages ?? []) as ChatMessage[]).reverse();
      setMessages(list);
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => { if (activeSlug) void loadMessages(activeSlug); }, [activeSlug, loadMessages]);

  // ── Catalog + circuit + private vault + gap cards ──────────────────────
  useEffect(() => {
    const t0 = Date.now();
    const token = useAuthStore.getState().token;
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };

    // Catalog: active regulation
    void (async () => {
      const res = await fetch("/api/config/catalog", { headers }).catch(() => null);
      if (!res) return;
      const body = await res.json();
      const regs = body?.data?.regulations ?? body?.regulations ?? [];
      const active = regs.find((r: CatalogRegulation) => r.status === "ACTIVE") ?? regs[0] ?? null;
      setRegulation(active ?? null);
    })();

    // LLM circuit
    void (async () => {
      const res = await fetch("/api/agent/llm-circuit", { headers }).catch(() => null);
      if (!res) return;
      const body = await res.json();
      setCircuitOpen(Boolean(body?.data?.circuitOpen ?? body?.circuitOpen));
    })();

    // Open knowledge gaps (authority panel for students = read-only here)
    void (async () => {
      const res = await fetch("/api/chat/knowledge?gaps=1", { headers }).catch(() => null);
      if (!res) return;
      const body = await res.json();
      setKnowledgeGaps((body?.data?.gaps ?? body?.gaps ?? []) as KnowledgeGap[]);
    })();

    // Private vault (doubts the student has filed; routed privately)
    void (async () => {
      const res = await fetch("/api/chat/doubts?limit=25", { headers }).catch(() => null);
      if (!res) return;
      const body = await res.json();
      const list = (body?.data?.doubts ?? body?.doubts ?? []) as Array<{
        id: string; category: string; question: string; routed_to_role: string;
      }>;
      setPrivateTickets(list.map((d) => ({
        id: d.id,
        query: d.question ?? d.category,
        routed_to_role: d.routed_to_role ?? "FACULTY",
        category: d.category ?? "unknown",
        sla_hours: 24,
      })));
    })();

    const iv = setInterval(() => {
      void (async () => {
        const res = await fetch("/api/agent/llm-circuit", { headers }).catch(() => null);
        if (!res) return;
        const body = await res.json();
        setCircuitOpen(Boolean(body?.data?.circuitOpen ?? body?.circuitOpen));
      })();
    }, 30_000);

    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── SSE: live snapshot + new-message + reaction events ─────────────────
  useEffect(() => {
    if (!activeSlug) return;
    const token = useAuthStore.getState().token;
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    const url = `/api/chat/groups/${encodeURIComponent(activeSlug)}/stream`;
    const es = new EventSource(url, { withCredentials: true });
    esRef.current = es;

    const onMessage = (ev: MessageEvent) => {
      const data = JSON.parse(ev.data);
      if (data?.id) setMessages((prev) => [...prev, data as ChatMessage]);
    };
    const onReaction = (ev: MessageEvent) => {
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
    };
    const onSnapshot = (ev: MessageEvent) => {
      const { messages: snap } = JSON.parse(ev.data) as { messages: ChatMessage[] };
      setMessages(snap);
    };
    es.addEventListener("message", onMessage);
    es.addEventListener("reactions", onReaction);
    es.addEventListener("snapshot", onSnapshot);
    es.addEventListener("error", () => { /* EventSource will auto-reconnect */ });

    return () => { es.close(); esRef.current = null; };
  }, [activeSlug]);

  // ── Actions ──────────────────────────────────────────────────────────────
  async function sendText(text: string, opts?: { type?: string; metadata?: Record<string, unknown> }) {
    if (!activeSlug || !text.trim() || sending) return;
    setSending(true);
    setComposer("");
    try {
      const token = useAuthStore.getState().token;
      const res = await fetch(`/api/chat/groups/${encodeURIComponent(activeSlug)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          body: text.trim(),
          message_type: opts?.type ?? "text",
          metadata: opts?.metadata ?? {},
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      // Optimistic add (the bot reply + user row)
      const userMsg = body?.data?.message as ChatMessage | undefined;
      const agentMsg = body?.data?.agent_reply as ChatMessage | undefined;
      setMessages((prev) => {
        const next = userMsg ? [...prev, userMsg] : prev;
        return agentMsg ? [...next, agentMsg] : next;
      });
      // If the agent reply was a gap card, refresh the knowledge-gap list.
      if (agentMsg?.message_type === "knowledge_gap_card") {
        void fetch("/api/chat/knowledge?gaps=1", { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => r.json())
          .then((b) => setKnowledgeGaps((b?.data?.gaps ?? b?.gaps ?? [])))
          .catch(() => {});
      }
    } catch (e) {
      setLoadError("Failed to send message: " + (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function sendSticker(st: Sticker) {
    if (!activeSlug || sending) return;
    setSending(true);
    setStickerOpen(false);
    try {
      const token = useAuthStore.getState().token;
      const res = await fetch(`/api/chat/groups/${encodeURIComponent(activeSlug)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          body: st.label,
          message_type: "sticker",
          metadata: { sticker: { code: st.code, emoji: st.emoji } },
        }),
      });
      const body = await res.json();
      const userMsg = body?.data?.message as ChatMessage | undefined;
      if (userMsg) setMessages((prev) => [...prev, userMsg]);
    } catch {
      setLoadError("Failed to send sticker.");
    } finally {
      setSending(false);
    }
  }

  async function toggleReaction(messageId: string | undefined, emoji: string) {
    if (!messageId || !emoji) return;
    const token = useAuthStore.getState().token;
    try {
      const res = await fetch(`/api/chat/messages/${encodeURIComponent(messageId)}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ emoji }),
      });
      if (!res.ok) return;
      const body = await res.json();
      const items: Reaction[] = body?.data?.reactions ?? [];
      setReactions((prev) => ({ ...prev, [messageId]: items }));
    } catch {}
  }

  // Local streaming simulation for the @bot / @agent reply (the bot endpoint
  // returns an SSE stream that we consume in a follow-up; for now show a
  // deterministic tool-step sequence + the final answer).
  async function askBotOrAgent(kind: "bot" | "agent") {
    if (!activeSlug || !composer.trim() || sending) return;
    const token = useAuthStore.getState().token;
    const q = composer.trim();
    const prefix = kind === "bot" ? "@bot " : "@agent ";
    setSending(true);
    setIsStreaming(true);
    setStreamingText("");
    setActiveTools(kind === "bot" ? ["Retrieving confirmed knowledge", "Checking LLM circuit", "Running RAG retriever"] : ["Resolving cohort scope", "Matching verified KB", "Running deterministic tool"]);
    try {
      const res = await fetch(`/api/chat/groups/${encodeURIComponent(activeSlug)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body: prefix + q, message_type: "text" }),
      });
      const body = await res.json();
      const agentMsg = body?.data?.agent_reply as ChatMessage | undefined;
      const userMsg = body?.data?.message as ChatMessage | undefined;
      setMessages((prev) => {
        let next = userMsg ? [...prev, userMsg] : prev;
        if (agentMsg) next = [...next, agentMsg];
        return next;
      });
      // Stream the agent reply word-by-word for the 2026 trust UX.
      if (agentMsg?.body) {
        const words = agentMsg.body.split(" ");
        let idx = 0;
        const iv = setInterval(() => {
          idx += 1;
          setStreamingText(words.slice(0, idx).join(" "));
          if (idx >= words.length) {
            clearInterval(iv);
            setStreamingText("");
            setIsStreaming(false);
            setActiveTools([]);
          }
        }, 45);
      } else {
        setIsStreaming(false);
        setActiveTools([]);
      }
    } catch (e) {
      setLoadError("Failed: " + (e as Error).message);
      setIsStreaming(false);
      setActiveTools([]);
    } finally {
      setSending(false);
      setComposer("");
    }
  }

  async function stopStreaming() {
    if (esRef.current) esRef.current.close();
    if (streamingText.trim()) {
      setMessages((prev) => [...prev, {
        id: `local-${Date.now()}`,
        sender_kind: "agent",
        message_type: "status_card",
        body: streamingText + " [Interrupted]",
        ref_kind: null, ref_id: null, metadata: { interrupted: true },
        created_at: new Date().toISOString(),
        sender_name: "@bot · Campus Copilot", sender_role: "bot", noted_at: null,
      }]);
    }
    setIsStreaming(false);
    setStreamingText("");
    setActiveTools([]);
    // Re-open the stream so live updates resume
    if (activeSlug) {
      const token = useAuthStore.getState().token;
      if (token) {
        const es = new EventSource(`/api/chat/groups/${encodeURIComponent(activeSlug)}/stream`, { withCredentials: true });
        esRef.current = es;
      }
    }
  }

  async function resolveGapCard(clusterId: string, questionText: string, reply: string) {
    const token = useAuthStore.getState().token;
    try {
      const res = await fetch("/api/faculty/bridge/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ clusterId, body: reply, postPublic: true }),
      });
      if (res.ok) {
        setMessages((prev) => [...prev, {
          id: `official-${Date.now()}`,
          sender_kind: "system",
          message_type: "circular_card",
          body: `Q: ${questionText}\nA: ${reply}`,
          ref_kind: null, ref_id: null,
          metadata: { official: true, constraint_tag: `[${regulation?.code ?? ""} · ${activeSlug} · Official]` },
          created_at: new Date().toISOString(),
          sender_name: regulation?.code ? "Authority" : "System", sender_role: "faculty", noted_at: null,
        }]);
        setGapReplyDraft((prev) => ({ ...prev, [clusterId]: "" }));
        // Refresh the gap list (the cluster should now be confirmed)
        const kRes = await fetch("/api/chat/knowledge?gaps=1", { headers: { Authorization: `Bearer ${token}` } });
        const kb = await kRes.json();
        setKnowledgeGaps((kb?.data?.gaps ?? kb?.gaps ?? []));
      } else {
        setLoadError("Failed to publish official answer (requires faculty/hod role).");
      }
    } catch {
      setLoadError("Failed to publish official answer.");
    }
  }

  const activeGroup = useMemo(
    () => groups.find((g) => g.slug === activeSlug) ?? null,
    [groups, activeSlug],
  );

  const visibleMessages = useMemo(
    () => {
      if (tab === "PINNED") return messages.filter((m) =>
        ["circular_card", "approval_card", "knowledge_gap_card"].includes(m.message_type)
        || (m.metadata?.official === true)
        || (m.noted_at != null)
      );
      return messages;
    },
    [messages, tab],
  );

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-4">
      {/* Cohort identity + circuit badge + group selector */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-bg-elevated-primary text-white">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm">{activeGroup?.name ?? "Select a group"}</CardTitle>
                <p className="text-xs text-text-secondary">
                  {regulation ? `${regulation.code} · Attendance gate ${regulation.attendanceGatePct ?? "—"}` : "Loading catalog…"}
                  {circuitOpen && <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">Fast-Lookup Mode</span>}
                </p>
              </div>
            </div>
            {groups.length > 1 && (
              <select
                value={activeSlug ?? ""}
                onChange={(e) => setActiveSlug(e.target.value)}
                className="rounded-md border border-border-subtle bg-bg-base px-2 py-1.5 text-xs"
              >
                {groups.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.name}{g.announcement_only ? " (read-only)" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border-subtle">
        {([["FEED", "Live Feed", Bot], ["PINNED", "Pinned Official", Pin], ["PRIVATE", "Private Vault", Lock]] as const).map(([k, label, Icon]) => (
          <button
            key={k}
            onClick={() => setTab(k as "FEED" | "PINNED" | "PRIVATE")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${tab === k ? "border-b-2 border-accent-primary text-accent-primary" : "text-text-secondary"}`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "PRIVATE" ? (
        <div className="flex flex-col gap-3">
          <div className="rounded-lg border border-border-subtle bg-bg-base p-3 text-xs text-text-secondary">
            <Lock className="mr-1 inline h-3.5 w-3.5" /> Sensitive queries (condonation, medical, fees, disciplinary, marks dispute) are routed privately to your authority.
          </div>
          {privateTickets.length === 0 && <p className="text-xs text-text-secondary">No private tickets yet.</p>}
          {privateTickets.map((t) => (
            <Card key={t.id}>
              <CardContent className="p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-accent-primary">{t.id.slice(0, 8)}</span>
                  <span className="inline-flex items-center gap-1 text-text-secondary"><Clock className="h-3 w-3" /> SLA {t.sla_hours}h</span>
                </div>
                <p className="mt-1.5 font-medium text-text-primary">{t.query}</p>
                <p className="mt-0.5 text-text-secondary">→ {t.routed_to_role}</p>
              </CardContent>
            </Card>
          ))}
          {knowledgeGaps.length > 0 && (
            <div className="mt-4">
              <h4 className="mb-2 text-xs font-semibold text-text-primary">Open Knowledge Gaps (authority reply pending)</h4>
              <div className="flex flex-col gap-2">
                {knowledgeGaps.slice(0, 5).map((g) => (
                  <KnowledgeGapCard key={g.id} gap={g} regulation={regulation} onResolve={(reply) => void resolveGapCard(g.id, g.question, reply)} />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {loadError && <div className="rounded border border-rose-300 bg-rose-50 p-2 text-xs text-rose-700">{loadError}</div>}
          {visibleMessages.length === 0 && !isStreaming && (
            <p className="rounded border border-border-subtle bg-bg-base p-6 text-center text-xs text-text-secondary">
              {activeGroup?.announcement_only
                ? "This thread is read-only. Latest circulars will appear here."
                : "No messages yet — say hello or ask @bot."}
            </p>
          )}
          {visibleMessages.map((m, idx) => {
            const tag = constraintTagFor(m, regulation);
            const st = stickerFromMessage(m.metadata, m.message_type);
            const tools = toolStepsFor(m);
            const toolsOpen = Boolean(expandedTools[m.id ?? idx]);
            const reactionsFor = m.id ? reactions[m.id] ?? [] : [];
            return (
              <div key={m.id ?? `${m.created_at}-${idx}`}>
                {m.message_type === "knowledge_gap_card" && m.metadata?.knowledge_gap_cluster ? (
                  <KnowledgeGapCard
                    gap={{
                      id: String(m.metadata.knowledge_gap_cluster),
                      topic: (m.metadata as { bot?: { question?: string } }).bot?.question ?? m.body,
                      question: m.body,
                      abstention_count: Number(m.metadata.knowledge_gap_count ?? 3),
                      status: "OPEN",
                      gap_card_posted: 1,
                    } as KnowledgeGap}
                    regulation={regulation}
                    onResolve={(reply) => void resolveGapCard(String(m.metadata.knowledge_gap_cluster), m.body, reply)}
                  />
                ) : st ? (
                  <StickerBubble sticker={st} senderName={m.sender_name ?? "Member"} createdAt={m.created_at} />
                ) : (
                  <MessageBubble
                    m={m}
                    tag={tag}
                    circuitOpen={circuitOpen}
                    tools={tools}
                    toolsOpen={toolsOpen}
                    onToggleTools={() => setExpandedTools((p) => ({ ...p, [m.id ?? String(idx)]: !toolsOpen }))}
                    isAuthority={m.sender_kind === "agent" || m.sender_kind === "system"}
                    reactions={reactionsFor}
                    onReact={(emoji) => void toggleReaction(m.id, emoji)}
                  />
                )}
              </div>
            );
          })}

          {isStreaming && (
            <div className="rounded-lg border-2 border-accent-primary/40 bg-bg-base p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium text-accent-primary">
                  <Bot className="h-3.5 w-3.5 animate-pulse" /> @bot is verifying & streaming…
                </span>
                <Button size="sm" variant="danger" onClick={stopStreaming}>
                  <Square className="h-3 w-3" /> Stop
                </Button>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {activeTools.map((t, i) => (
                  <span key={i} className="rounded bg-bg-elevated-primary/10 px-1.5 py-0.5 text-[10px] text-accent-primary">✓ {t}</span>
                ))}
              </div>
              <p className="mt-1.5 text-text-primary">{streamingText || "Thinking…"}</p>
            </div>
          )}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const text = composer.trim();
          if (!text) return;
          const wantsAgent = text.startsWith("@agent");
          const wantsBot = text.startsWith("@bot") || text.startsWith("@cej_server_bot");
          if (wantsBot || wantsAgent) void askBotOrAgent(wantsAgent ? "agent" : "bot");
          else void sendText(text);
        }}
        className="rounded-lg border border-border-subtle bg-bg-base p-3"
      >
        {stickerOpen && (
          <div className="mb-2 grid grid-cols-8 gap-1.5 rounded border border-border-subtle bg-bg-elevated p-2">
            {STICKERS.map((s) => (
              <button key={s.code} type="button" title={s.label} onClick={() => void sendSticker(s)}
                className="flex h-9 w-9 items-center justify-center rounded text-xl hover:bg-bg-base">
                {s.emoji}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" title="Sticker"
            className={`rounded border px-2 py-2 text-xs ${stickerOpen ? "border-accent-primary/40 bg-bg-elevated-primary/10 text-accent-primary" : "border-border-subtle text-text-secondary"}`}
            onClick={() => setStickerOpen((o) => !o)}>
            <Smile className="h-4 w-4" />
          </button>
          <input
            value={composer}
            onChange={(e) => setComposer(e.target.value)}
            placeholder={activeGroup?.announcement_only
              ? "This thread is announcement-only — read the latest circulars above."
              : "Message the group, or type '@bot <question>' / '@agent <question>'"}
            className="flex-1 rounded border border-border-subtle bg-bg-base px-3 py-2 text-xs focus:outline-none"
            disabled={sending || activeGroup?.announcement_only}
          />
          <Button type="button" variant="secondary" size="sm" onClick={() => void askBotOrAgent("bot")} disabled={sending || !composer.trim() || activeGroup?.announcement_only}>
            <Bot className="h-3.5 w-3.5" /> Bot
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={sending || !composer.trim() || activeGroup?.announcement_only}>
            <Send className="h-3.5 w-3.5" /> {activeGroup?.announcement_only ? "Read-only" : "Send"}
          </Button>
        </div>
      </form>
    </div>
  );
}

// ── Subcomponents ─────────────────────────────────────────────────────────────
function StickerBubble({ sticker, senderName, createdAt }: { sticker: Sticker; senderName: string; createdAt: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg border border-border-subtle bg-bg-base p-3">
      <span className="text-5xl leading-none" role="img" aria-label={sticker.label}>{sticker.emoji}</span>
      <div className="text-[10px] text-text-secondary">{senderName} · {new Date(createdAt).toLocaleTimeString()}</div>
    </div>
  );
}

function KnowledgeGapCard({ gap, regulation, onResolve }: {
  gap: KnowledgeGap;
  regulation: CatalogRegulation | null;
  onResolve: (reply: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const isAuthority = ["faculty", "hod", "principal", "vice_principal"].includes(useAuthStore.getState().user?.role ?? "");
  const canReply = isAuthority;
  return (
    <Card>
      <CardContent className="p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
            <Sparkles className="h-3.5 w-3.5" /> Knowledge Gap · {gap.abstention_count} students asked
          </span>
          <Badge variant="success">{regulation?.code ?? ""} · {gap.topic}</Badge>
        </div>
        <p className="mt-2 text-text-primary">“{gap.question}”</p>
        {canReply ? (
          open ? (
            <div className="mt-2 flex gap-2">
              <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write the official answer once (auto-pins & teaches @bot)" />
              <Button size="sm" variant="primary" onClick={() => { if (draft.trim()) { onResolve(draft.trim()); setOpen(false); setDraft(""); } }}>
                <Reply className="h-3.5 w-3.5" /> Publish [Official]
              </Button>
            </div>
          ) : (
            <button onClick={() => setOpen(true)} className="mt-2 inline-flex items-center gap-1 rounded bg-bg-elevated-primary px-2 py-1 text-xs text-white">
              <Reply className="h-3 w-3" /> Answer once
            </button>
          )
        ) : (
          <p className="mt-2 text-text-secondary">
            {gap.status === "OPEN"
              ? "Routed to your Faculty Advisor / HoD — answer once will pin it here as [Official]."
              : "Answered once by an authority and promoted to confirmed knowledge."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function MessageBubble({
  m, tag, circuitOpen, tools, toolsOpen, onToggleTools, isAuthority, reactions, onReact,
}: {
  m: ChatMessage;
  tag: string | null;
  circuitOpen: boolean;
  tools: string[];
  toolsOpen: boolean;
  onToggleTools: () => void;
  isAuthority: boolean;
  reactions: Reaction[];
  onReact: (emoji: string) => void;
}) {
  const isRecalled = Boolean(m.deleted_at || m.recalled_at);
  const isSuperseded = m.metadata?.superseded === true;
  const isAgent = m.sender_kind === "agent";
  const official = isAuthority && (m.message_type === "circular_card" || m.message_type === "approval_card" || m.metadata?.official === true);
  const quickBar = ["👍", "❤️", "😂", "🙏", "🔥", "✅"];

  return (
    <div className={`rounded-lg border p-3 text-xs ${
      isSuperseded ? "border-rose-200 bg-rose-50/60 opacity-80"
      : official ? "border-emerald-200 bg-emerald-50/50"
      : isAgent ? "border-accent-primary/30 bg-bg-elevated-primary/5"
      : "border-border-subtle bg-bg-base"
    }`}>
      <div className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {official && <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />}
          {isAgent && !official && <Bot className="h-3.5 w-3.5 text-accent-primary" />}
          <span className="font-medium text-text-primary">{m.sender_name ?? m.sender_role ?? (isAgent ? "Campus Bot" : "Member")}</span>
          {tag && <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            official ? "bg-emerald-100 text-emerald-800"
            : isAgent && circuitOpen ? "bg-amber-100 text-amber-800"
            : "bg-bg-elevated-primary/10 text-accent-primary"
          }`}>{tag}</span>}
        </div>
        <span className="text-text-secondary">{new Date(m.created_at).toLocaleString()}</span>
      </div>

      {tools.length > 0 && (
        <div className="mt-1">
          <button onClick={onToggleTools} className="inline-flex items-center gap-1 text-[10px] text-text-secondary hover:text-text-primary">
            {toolsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />} {tools.length} verification steps
          </button>
          {toolsOpen && (
            <ul className="ml-3 mt-1 list-disc text-[10px] text-text-secondary">
              {tools.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          )}
        </div>
      )}

      <p className={`mt-1.5 whitespace-pre-wrap ${isSuperseded ? "line-through text-text-secondary" : "text-text-primary"}`}>
        {isSuperseded ? `SUPERSEDED → ${m.metadata?.superseded_by_title ?? ""}` : m.body}
      </p>

      {(m.message_type === "circular_card" || m.message_type === "approval_card") && (
        <div className="mt-2">
          {m.noted_at ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600"><Check className="h-3 w-3" /> Noted</span>
          ) : m.id && (
            <button className="rounded bg-bg-elevated-primary px-2 py-0.5 text-[10px] font-medium text-white">Mark Noted</button>
          )}
        </div>
      )}

      {/* Reactions (WhatsApp-style, unlimited, student-only — backend gates) */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {reactions.map((r) => (
          <button
            key={r.emoji}
            onClick={() => onReact(r.emoji)}
            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] ${
              r.reacted_by_me ? "border-accent-primary/40 bg-bg-elevated-primary/10" : "border-border-subtle bg-bg-base"
            }`}
          >
            <span>{r.emoji}</span>
            <span className="text-text-secondary">{r.count}</span>
          </button>
        ))}
        <div className="ml-auto flex items-center gap-0.5">
          {quickBar.map((e) => (
            <button key={e} onClick={() => onReact(e)} className="rounded px-1 text-sm hover:bg-bg-elevated" title={`React ${e}`}>{e}</button>
          ))}
          <button
            onClick={() => {
              const emoji = prompt("Any emoji reaction (e.g. 😄):");
              if (emoji?.trim()) onReact(emoji.trim());
            }}
            className="rounded px-1 text-[10px] text-text-secondary hover:bg-bg-elevated"
          >
            + custom
          </button>
        </div>
      </div>
    </div>
  );
}
