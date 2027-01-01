"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import {
  Mic,
  MicOff,
  Send,
  X,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Sparkles,
  Settings,
  Trash2,
  Plus,
  Search,
  Brain,
  Zap,
  Database,
  Clock,
  AlertCircle,
  ExternalLink,
  Menu,
  X as XIcon,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
} from "lucide-react";
import { useBotStore, type BotMsg, type Citation } from "./store";
import { useBotChat } from "./useBotChat";
import type { AgentToolName } from "@/lib/agent/toolGateway";
import { useApi } from "@/hooks/useApi";
import { useAuthStore } from "@/stores/authStore";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { playAudioFeedback } from "@/lib/sound";
import { BOT_STRINGS } from "@/lib/i18n/bot-strings";
import { parseVoiceCommand, type VoiceCommand } from "@/lib/voice";

// Lazy-load heavy 3D particles only when needed
const PipelineParticles = dynamic(
  () => import("./PipelineParticles").then((m) => m.PipelineParticles),
  { ssr: false }
);

// Types for backend SSE events
interface PipelineStatusEvent {
  stage: "loading_model" | "compacting_context" | "searching" | "fetching" | "own_mind" | "thinking" | "talking" | "done";
  message?: string;
  progress?: number;
}

interface QueueEvent {
  position: number;
  activeUsers: number;
  estimatedWaitSeconds: number;
}

interface SourcesEvent {
  sources: Array<{
    title: string;
    pageUrl: string;
    retrievedLive: boolean;
  }>;
}

interface SessionData {
  id: string;
  title: string;
  messageCount: number;
  usedTokens: number;
  maxContextTokens: number;
  createdAt: string;
  updatedAt: string;
}

// Pipeline stage configuration
const PIPELINE_STAGES = [
  { id: "loading_model", label: "Loading model", icon: Brain, color: "#634eb8" },
  { id: "compacting_context", label: "Compacting context", icon: Database, color: "#4b3b8f" },
  { id: "searching", label: "Searching knowledge", icon: Search, color: "#4b3b8f" },
  { id: "fetching", label: "Fetching sources", icon: ExternalLink, color: "#4b3b8f" },
  { id: "own_mind", label: "Internal reasoning", icon: Zap, color: "#4b3b8f" },
  { id: "thinking", label: "Thinking", icon: Sparkles, color: "#634eb8" },
  { id: "talking", label: "Streaming response", icon: Mic, color: "#22c55e" },
  { id: "done", label: "Complete", icon: Check, color: "#10b981" },
] as const;

type PipelineStageId = typeof PIPELINE_STAGES[number]["id"];

// Session store for multi-session management
interface SessionStore {
  sessions: SessionData[];
  activeSessionId: string | null;
  fetchSessions: () => Promise<void>;
  createSession: () => Promise<string>;
  switchSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  clearSession: (id: string) => Promise<void>;
}

// Local storage key for session cache
const SESSION_CACHE_KEY = "ucej_sessions_cache";

export function UcejChatView({
  sessionId: initialSessionId,
  onSessionChange,
  onSwitchToVoice,
  apiBaseUrl = (process.env.NEXT_PUBLIC_APP_BASE_URL as string) || (process.env.NEXT_PUBLIC_API_BASE_URL as string) || "",
}: {
  sessionId?: string;
  onSessionChange?: (newSessionId: string) => void;
  onSwitchToVoice?: () => void;
  apiBaseUrl?: string;
}) {
  // Bot chat state
  const api = useApi();
  const {
    lang,
    conversationId,
    appendUser,
    appendDraft,
    setDraftContent,
    setDraftCitations,
    setDraftStatus,
    setConversationId,
    setStreaming,
    setError,
    messages,
    streaming,
    error,
  } = useBotStore();

  const { send } = useBotChat();
  const { token } = useAuthStore();
  const { listening: sttListening, interim: sttTranscript, start: startStt, stop: stopStt } = useSpeechRecognition({ lang });

  // UCEJ-specific state
  const [pipelineStage, setPipelineStage] = useState<PipelineStageId | null>(null);
  const [pipelineProgress, setPipelineProgress] = useState(0);
  const [queueData, setQueueData] = useState<QueueEvent | null>(null);
  const [sources, setSources] = useState<SourcesEvent["sources"]>([]);
  const [deepReasoning, setDeepReasoning] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialSessionId || null);
  const [contextTokens, setContextTokens] = useState({ used: 0, max: 0 });
  const [showPipeline, setShowPipeline] = useState(false);

  // Refs for SSE connection
  const eventSourceRef = useRef<EventSource | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastPipelineStageRef = useRef<PipelineStageId | null>(null);

  // Scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streaming, scrollToBottom]);

  // Load sessions from backend
  const loadSessions = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl || ""}/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
        // Cache in localStorage
        localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(data.sessions || []));
      } else {
        // Fallback to cache
        const cached = localStorage.getItem(SESSION_CACHE_KEY);
        if (cached) setSessions(JSON.parse(cached));
      }
    } catch {
      const cached = localStorage.getItem(SESSION_CACHE_KEY);
      if (cached) setSessions(JSON.parse(cached));
    }
  }, [apiBaseUrl, token]);

  // Create new session
  const createSession = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl || ""}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        const newSession: SessionData = {
          id: data.sessionId,
          title: "New Chat",
          messageCount: 0,
          usedTokens: 0,
          maxContextTokens: data.maxContextTokens || 8192,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(data.sessionId);
        onSessionChange?.(data.sessionId);
        return data.sessionId;
      }
    } catch (e) {
      console.error("Failed to create session:", e);
    }
    return null;
  }, [apiBaseUrl, token, onSessionChange]);

  // Switch session
  const switchSession = useCallback(async (id: string) => {
    try {
      const res = await fetch(`${apiBaseUrl || ""}/sessions/${id}/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        // Reset bot store with new session messages
        useBotStore.getState().reset();
        data.messages?.forEach((msg: any) => {
          useBotStore.getState().appendUser(msg.content);
          // Note: This is simplified - real implementation would restore full message history
        });
        setActiveSessionId(id);
        setConversationId(id);
        onSessionChange?.(id);
        loadSessions();
      }
    } catch (e) {
      console.error("Failed to switch session:", e);
    }
  }, [apiBaseUrl, token, onSessionChange, setConversationId, loadSessions]);

  // Clear session messages
  const clearSession = useCallback(async (id: string) => {
    try {
      await fetch(`${apiBaseUrl || ""}/sessions/${id}/messages`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      useBotStore.getState().reset();
      loadSessions();
    } catch (e) {
      console.error("Failed to clear session:", e);
    }
  }, [apiBaseUrl, token, loadSessions]);

  // Delete session
  const deleteSession = useCallback(async (id: string) => {
    try {
      await fetch(`${apiBaseUrl || ""}/sessions/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setConversationId(null);
      }
      loadSessions();
    } catch (e) {
      console.error("Failed to delete session:", e);
    }
  }, [apiBaseUrl, token, activeSessionId, setConversationId, loadSessions]);

  // Load sessions on mount
  useEffect(() => {
    loadSessions();
    if (initialSessionId) {
      setActiveSessionId(initialSessionId);
    }
  }, [loadSessions, initialSessionId]);

  // SSE connection for real-time pipeline events
  useEffect(() => {
    if (!streaming || !conversationId) {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      return;
    }

    const es = new EventSource(`${apiBaseUrl || ""}/api/bot/stream?conversationId=${conversationId}`, {
      // Note: EventSource doesn't support custom headers, so auth via cookie or query param
    });

    eventSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        const frame = JSON.parse(event.data);
        const ev = frame.event;
        const data = frame.data;

        switch (ev) {
          case "status": {
            const statusData = data as PipelineStatusEvent;
            if (statusData.stage && PIPELINE_STAGES.some(s => s.id === statusData.stage)) {
              setPipelineStage(statusData.stage);
              setPipelineProgress(statusData.progress || 0);
              lastPipelineStageRef.current = statusData.stage;
              setShowPipeline(true);
            }
            if (statusData.stage === "done") {
              // Collapse pipeline on completion
              setTimeout(() => setShowPipeline(false), 800);
            }
            break;
          }
          case "queue": {
            const queuePayload = data as QueueEvent;
            if (queuePayload.position && queuePayload.position > 0) {
              setQueueData(queuePayload);
            } else {
              setQueueData(null);
            }
            break;
          }
          case "sources": {
            const sourcesPayload = data as SourcesEvent;
            setSources(sourcesPayload.sources || []);
            break;
          }
          case "context": {
            setContextTokens({ used: data.usedTokens, max: data.maxContextTokens });
            break;
          }
          case "done": {
            setPipelineStage("done");
            setPipelineProgress(100);
            setQueueData(null);
            setTimeout(() => setShowPipeline(false), 800);
            break;
          }
        }
      } catch (e) {
        console.warn("Failed to parse SSE frame:", e);
      }
    };

    es.onerror = () => {
      // Connection lost - will retry automatically
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [streaming, conversationId, apiBaseUrl]);

  // Handle send message. `tool` is an optional explicit agent tool: the chat
  // route only injects retrieved tool data when a tool name is present, so a
  // source-backed shortcut must carry one (see pendingAgentTool in the store).
  const handleSend = useCallback(async (text: string, tool?: AgentToolName) => {
    if (!text.trim() || streaming) return;

    // Reset pipeline state
    setPipelineStage("loading_model");
    setPipelineProgress(0);
    setShowPipeline(true);
    setSources([]);
    setQueueData(null);

    // Send with deepReasoning flag
    await send(text, lang, undefined, { ...(deepReasoning ? { deepReasoning: true } : {}), ...(tool ? { tool } : {}) } as any);
  }, [send, lang, streaming, deepReasoning]);

  // Drain a message queued by a page-level agent shortcut (faculty dashboard
  // action buttons). Consuming from the store instead of a one-shot window
  // event means the message survives the lazy chunk load and is never dropped.
  // The queue is only cleared once the send is actually accepted, so a message
  // arriving mid-stream is retried when streaming finishes.
  useEffect(() => {
    const state = useBotStore.getState();
    const queued = state.pendingAgentMessage;
    if (!queued || streaming) return;
    const queuedTool = state.pendingAgentTool;
    state.setPendingAgentMessage(null);
    void handleSend(queued, queuedTool ?? undefined);
  }, [handleSend, streaming]);

  // Handle voice toggle
  const handleVoiceToggle = useCallback(() => {
    if (sttListening) {
      stopStt();
    } else {
      startStt();
    }
  }, [sttListening, startStt, stopStt]);

  // Handle stop
  const handleStop = useCallback(() => {
    stop();
    abortControllerRef.current?.abort();
    setShowPipeline(false);
    setPipelineStage(null);
    setQueueData(null);
  }, [stop]);

  // handleSwitchToVoice removed 2026-12-27 — the header "Voice" button that
  // called it was removed (it jumped to the separate voice-orb interface).
  // The onSwitchToVoice prop is retained for API compatibility but unwired.

  // Input change handler for reactive glow
  const [inputValue, setInputValue] = useState("");
  const [inputGlow, setInputGlow] = useState(false);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInputValue(value);
    setInputGlow(value.length > 0);
  }, []);

  // Calculate context percentage
  const contextPercent = contextTokens.max > 0
    ? Math.min(100, Math.round((contextTokens.used / contextTokens.max) * 100))
    : 0;

  // Render pipeline status banner
  const renderPipelineBanner = () => {
    if (!showPipeline || !pipelineStage) return null;

    const stageConfig = PIPELINE_STAGES.find(s => s.id === pipelineStage);
    if (!stageConfig) return null;

    const StageIcon = stageConfig.icon;

    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        exit={{ opacity: 0, height: 0 }}
        className="relative mb-4"
      >
        {/* Animated pipeline particles */}
        <PipelineParticles stage={pipelineStage} progress={pipelineProgress} className="absolute inset-0 pointer-events-none" />

        <div className="relative surface-card p-3 rounded-xl border border-primary/20 bg-bg-elevated/95 backdrop-blur-sm">
          {/* Stage tracker */}
          <div className="flex items-center gap-2 mb-2">
            <StageIcon className="w-4 h-4" style={{ color: stageConfig.color }} />
            <span className="text-sm font-medium text-text-primary">{stageConfig.label}</span>
            {pipelineProgress > 0 && (
              <span className="text-xs text-text-muted ml-auto">{pipelineProgress}%</span>
            )}
          </div>

          {/* Progress bar */}
          <div className="h-1.5 bg-bg-tertiary rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ background: stageConfig.color }}
              initial={{ width: 0 }}
              animate={{ width: `${pipelineProgress}%` }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            />
          </div>

          {/* Step tracker - show all stages with current highlighted */}
          <div className="mt-3 flex items-center gap-1 overflow-x-auto pb-1">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isCurrent = stage.id === pipelineStage;
              const isPast = PIPELINE_STAGES.findIndex(s => s.id === pipelineStage) > idx;
              const StageIcon = stage.icon;

              return (
                <motion.div
                  key={stage.id}
                  layout
                  className={`flex flex-col items-center gap-1 px-2 ${
                    isCurrent ? "text-primary" : isPast ? "text-emerald-400" : "text-text-muted/40"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                      isCurrent ? "bg-primary/20 ring-2 ring-primary" :
                      isPast ? "bg-emerald-400/20 ring-2 ring-emerald-400" :
                      "bg-bg-tertiary"
                    }`}
                  >
                    <StageIcon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] whitespace-nowrap">{stage.label}</span>
                </motion.div>
              );
            })}
          </div>
        </div>
      </motion.div>
    );
  };

  // Render queue banner
  const renderQueueBanner = () => {
    if (!queueData || queueData.position <= 0) return null;

    const minutes = Math.ceil(queueData.estimatedWaitSeconds / 60);

    return (
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="mb-4 surface-card p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 backdrop-blur-sm"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center">
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-300">High traffic — queued</p>
            <p className="text-xs text-amber-500/80 mt-0.5">
              Position <span className="font-mono font-bold">{queueData.position}</span> of{" "}
              <span className="font-mono">{queueData.activeUsers}</span> active users · ~{minutes} min wait
            </p>
          </div>
          <div className="h-1.5 bg-amber-500/20 rounded-full overflow-hidden flex-1 max-w-xs">
            <motion.div
              className="h-full bg-amber-500 rounded-full"
              animate={{ width: `${Math.min(100, (1 / queueData.activeUsers) * 100)}%` }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            />
          </div>
        </div>
      </motion.div>
    );
  };

  // Render sources footer
  const renderSourcesFooter = () => {
    if (sources.length === 0) return null;

    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        className="mt-4 surface-card p-3 rounded-xl border border-primary/20 bg-bg-elevated/95 backdrop-blur-sm"
      >
        <div className="flex items-center gap-2 mb-2">
          <Database className="w-4 h-4 text-primary" />
          <span className="text-sm font-medium text-text-primary">Sources & Pages</span>
        </div>
        <div className="space-y-2">
          {sources.map((source, idx) => (
            <a
              key={idx}
              href={source.pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 p-2 rounded-lg bg-bg-tertiary/50 hover:bg-bg-tertiary transition-colors group"
            >
              <ExternalLink className="w-3.5 h-3.5 text-text-muted group-hover:text-primary transition-colors" />
              <span className="text-sm text-text-primary truncate flex-1">{source.title}</span>
              {source.retrievedLive && (
                <span className="text-xs px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                  Synced from live portal
                </span>
              )}
            </a>
          ))}
        </div>
      </motion.div>
    );
  };

  // Render message bubble
  const renderMessage = (msg: BotMsg) => {
    const isUser = msg.role === "user";
    const isStreaming = msg.status === "streaming";

    return (
      <motion.div
        key={msg.id}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}
      >
        {!isUser && (
          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center shrink-0 mt-1">
            <Brain className="w-4 h-4 text-primary" />
          </div>
        )}
        <div className={`flex-1 max-w-[85%] ${isUser ? "text-right" : ""}`}>
          <div
            className={`inline-block px-4 py-2.5 rounded-2xl ${
              isUser
                ? "bg-primary text-white rounded-tr-none"
                : "bg-bg-elevated border border-primary/20 rounded-tl-none"
            }`}
          >
            <p className="text-sm whitespace-pre-wrap">{msg.content || (isStreaming ? "▋" : "")}</p>
            {isStreaming && (
              <motion.span className="ml-1 inline-block" animate={{ opacity: [0, 1, 0] }} transition={{ duration: 0.8, repeat: Infinity }}>
                ▋
              </motion.span>
            )}
          </div>

          {/* Citations for completed messages */}
          {msg.citations && msg.citations.length > 0 && msg.status === "done" && !isUser && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" style={{ ...(isUser ? { justifyContent: "flex-end" } : {}) }}>
              {msg.citations.slice(0, 3).map((cite, idx) => (
                <a
                  key={idx}
                  href="#"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                >
                  [{idx + 1}]
                </a>
              ))}
              {msg.citations.length > 3 && (
                <span className="text-xs text-text-muted px-2">+{msg.citations.length - 3} more</span>
              )}
            </div>
          )}

          {/* Message actions row: copy / helpful / not helpful / retry */}
          {msg.status === "done" && msg.content && (
            <div
              className="mt-1.5 flex items-center gap-1 flex-wrap"
              style={{ ...(isUser ? { justifyContent: "flex-end" } : {}) }}
            >
              <button
                onClick={() => {
                  navigator.clipboard.writeText(msg.content!);
                  playAudioFeedback("warning");
                }}
                className="text-xs px-2 py-0.5 rounded bg-bg-tertiary text-text-muted hover:text-primary hover:bg-primary/10 transition-colors flex items-center gap-1"
                title="Copy"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
              {!isUser && (
                <>
                  <button
                    onClick={() => useBotStore.getState().setFeedback(msg.id, 1)}
                    className={`text-xs px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
                      msg.feedback === 1
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-bg-tertiary text-text-muted hover:text-emerald-400 hover:bg-emerald-500/10"
                    }`}
                    title="Helpful"
                  >
                    <ThumbsUp className="w-3 h-3" /> {msg.feedback === 1 ? "Helpful" : "Up"}
                  </button>
                  <button
                    onClick={() => useBotStore.getState().setFeedback(msg.id, -1)}
                    className={`text-xs px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
                      msg.feedback === -1
                        ? "bg-red-500/20 text-red-400"
                        : "bg-bg-tertiary text-text-muted hover:text-red-400 hover:bg-red-500/10"
                    }`}
                    title="Not helpful"
                  >
                    <ThumbsDown className="w-3 h-3" /> {msg.feedback === -1 ? "Not helpful" : "Down"}
                  </button>
                  <button
                    onClick={() => handleSend(msg.content!.slice(0, 500))}
                    className="text-xs px-2 py-0.5 rounded bg-bg-tertiary text-text-muted hover:text-primary hover:bg-primary/10 transition-colors flex items-center gap-1"
                    title="Ask again"
                  >
                    <RotateCcw className="w-3 h-3" /> Retry
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {isUser && (
          <div className="w-8 h-8 rounded-full bg-bg-tertiary flex items-center justify-center shrink-0 mt-1">
            <Settings className="w-4 h-4 text-text-muted" />
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="flex flex-col h-full w-full bg-bg-primary overflow-hidden">
      {/* Header */}
      <header className="surface-card border-b border-primary/20 bg-bg-elevated/95 backdrop-blur-sm flex-shrink-0">
        <div className="flex items-center gap-3 p-3">
          {/* Session selector */}
          <div className="relative">
            <button
              onClick={() => setShowSessions(!showSessions)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-bg-tertiary/50 hover:bg-bg-tertiary transition-colors"
            >
              <Database className="w-4 h-4 text-text-muted" />
              <span className="text-sm font-medium text-text-primary truncate max-w-[200px]">
                {sessions.find(s => s.id === activeSessionId)?.title || "New Chat"}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
            </button>

            {/* Sessions dropdown */}
            <AnimatePresence>
              {showSessions && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="absolute right-0 top-full mt-2 w-72 surface-card border border-primary/20 rounded-xl shadow-xl p-2 z-50"
                >
                  <div className="flex items-center justify-between px-2 py-2">
                    <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">Sessions</span>
                    <button onClick={() => setShowSessions(false)} className="p-1 hover:bg-bg-tertiary rounded">
                      <XIcon className="w-4 h-4 text-text-muted" />
                    </button>
                  </div>
                  <div className="border-t border-primary/10" />
                  <button
                    onClick={createSession}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-bg-tertiary transition-colors"
                  >
                    <Plus className="w-4 h-4 text-primary" />
                    <span className="text-sm text-text-primary">New Chat</span>
                  </button>
                  <div className="max-h-60 overflow-y-auto mt-1">
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        className="relative group"
                      >
                        <button
                          onClick={() => switchSession(session.id)}
                          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                            activeSessionId === session.id
                              ? "bg-primary/10 text-primary"
                              : "text-text-secondary hover:bg-bg-tertiary"
                          }`}
                        >
                          <Database className={`w-4 h-4 ${activeSessionId === session.id ? "text-primary" : "text-text-muted"}`} />
                          <span className="text-sm truncate flex-1">{session.title || "Untitled Chat"}</span>
                          {activeSessionId === session.id && <Check className="w-3.5 h-3.5 text-primary" />}
                        </button>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); clearSession(session.id); }}
                            className="p-1.5 rounded hover:bg-red-500/20 text-red-400 transition-colors"
                            title="Clear messages"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); deleteSession(session.id); }}
                            className="p-1.5 rounded hover:bg-red-500/20 text-red-400 transition-colors"
                            title="Delete session"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {sessions.length === 0 && (
                      <p className="px-3 py-4 text-center text-sm text-text-muted">No sessions yet</p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Context meter */}
          <div className="flex-1 flex items-center justify-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-full bg-bg-tertiary/50">
              <Database className="w-3.5 h-3.5 text-text-muted" />
              <span className="text-xs font-mono text-text-secondary">
                {contextPercent}%
              </span>
              <div className="w-24 h-1.5 bg-bg-tertiary rounded-full overflow-hidden ml-1">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: contextPercent > 80 ? "#ef4444" : contextPercent > 60 ? "#f59e0b" : "#22c55e" }}
                  initial={{ width: 0 }}
                  animate={{ width: `${contextPercent}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
              </div>
            </div>
          </div>

          {/* Voice switch button REMOVED 2026-12-27: it jumped to the separate
              voice-orb interface (onSwitchToVoice → setView("voice")), which
              tore down the chat panel — "switching to chat opened another
              interface". Voice input now lives inline in the composer mic
              button; the FloatingAgent header toggle is the only way between
              views. onSwitchToVoice prop kept for API compatibility but no
              longer wired to a visible control. */}
        </div>
      </header>

      {/* Pipeline status banner */}
      <div className="px-3">{renderPipelineBanner()}</div>

      {/* Queue banner */}
      <div className="px-3">{renderQueueBanner()}</div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3" ref={messagesEndRef}>
        {messages.length === 0 && !streaming && (
          <div className="flex flex-col items-center justify-center h-full text-text-muted">
            <Brain className="w-16 h-16 text-primary/30 mb-4" />
            <p className="text-lg font-medium text-text-secondary">UCEJ Neural Chat</p>
            <p className="text-sm mt-1 max-w-xs text-center">
              Ask anything about campus — attendance, gate passes, hostel, fees, circulars.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 justify-center">
              {["What's my attendance?", "Show gate pass status", "Hostel leave rules", "Fee due date"].map((q) => (
                <button
                  key={q}
                  onClick={() => handleSend(q)}
                  className="text-sm px-3 py-1.5 rounded-full bg-bg-tertiary/50 hover:bg-primary/20 text-text-secondary hover:text-primary border border-primary/20 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        <AnimatePresence mode="popLayout">
          {messages.map(renderMessage)}
        </AnimatePresence>
      </div>

      {/* Sources footer */}
      <div className="px-3 pb-3">{renderSourcesFooter()}</div>

      {/* Composer */}
      <div className="surface-card border-t border-primary/20 bg-bg-elevated/95 backdrop-blur-sm flex-shrink-0">
        <div className="p-3">
          <div
            className={`relative flex items-end gap-2 ${
              inputGlow ? "ring-2 ring-primary/50" : ""
            }`}
          >
            {/* Deep reasoning toggle */}
            <button
              onClick={() => setDeepReasoning(!deepReasoning)}
              className={`p-2 rounded-lg transition-colors flex-shrink-0 ${
                deepReasoning
                  ? "bg-primary/20 text-primary"
                  : "bg-bg-tertiary/50 text-text-muted hover:bg-bg-tertiary"
              }`}
              title={deepReasoning ? "Deep reasoning ON" : "Deep reasoning OFF"}
            >
              <Brain className="w-4.5 h-4.5" />
            </button>

            {/* Text input */}
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend(inputValue);
                  setInputValue("");
                  setInputGlow(false);
                }
              }}
              placeholder="Ask UCEJ Assistant..."
              className="flex-1 bg-bg-primary border border-primary/20 rounded-xl px-4 py-3 text-sm text-text-primary placeholder-text-muted/50 focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none min-h-[44px] max-h-32"
              rows={1}
              disabled={streaming}
            />

            {/* Voice / Send button */}
            <button
              onClick={sttListening ? stopStt : streaming ? handleStop : inputValue.trim() ? () => handleSend(inputValue) : handleVoiceToggle}
              disabled={!inputValue.trim() && !sttListening && !streaming}
              className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                streaming
                  ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
                  : sttListening
                  ? "bg-amber-500/20 text-amber-400 animate-pulse"
                  : inputValue.trim()
                  ? "bg-primary text-white hover:bg-primary/90"
                  : "bg-bg-tertiary/50 text-text-muted hover:bg-bg-tertiary"
              }`}
            >
              {streaming ? (
                <X className="w-5 h-5" />
              ) : sttListening ? (
                <Mic className="w-5 h-5" />
              ) : inputValue.trim() ? (
                <Send className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* STT transcript preview */}
          {sttTranscript && !streaming && (
            <p className="mt-2 text-xs text-text-muted flex items-center gap-1">
              <Mic className="w-3 h-3" />
              "{sttTranscript}" — press Enter to send or mic to stop
            </p>
          )}

          {/* Error banner */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-2 p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
              <button onClick={() => setError(null)} className="ml-auto p-1 hover:bg-red-500/20 rounded">
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

export default UcejChatView;