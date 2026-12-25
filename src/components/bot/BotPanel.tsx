"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useBotStore } from "./store";
import { useBotChat } from "./useBotChat";
import { subscribeBot } from "./crossTab";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import { BOT_STRINGS } from "@/lib/i18n/bot-strings";
import { playAudioFeedback } from "@/lib/sound";
import { useApi } from "@/hooks/useApi";
import { useAuthStore } from "@/stores/authStore";
import { BotHeader } from "./BotHeader";
import { BotMessages } from "./BotMessages";
import { BotComposer } from "./BotComposer";
import { Clock, HelpCircle } from "lucide-react";
import type { AgentToolName } from "@/lib/agent/toolGateway";

import dynamic from "next/dynamic";

// The listening-visualisation canvas bundles three + @react-three/fiber
// (heavy WebGL). It must not block the initial render of every page, so
// load it only when the user actually opens the bot panel.
const ListeningParticles = dynamic(() => import("./ListeningParticles").then((m) => m.ListeningParticles), {
  ssr: false,
});

export function BotPanel() {
  const api = useApi();
  const isMobile = useIsMobile();
  const vv = useVisualViewport();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastSpokenRef = useRef<string | null>(null);
  const lastUserQuestionRef = useRef("");


  const open = useBotStore((s) => s.open);
  const setOpen = useBotStore((s) => s.setOpen);
  const lang = useBotStore((s) => s.lang);
  const setLang = useBotStore((s) => s.setLang);
  const voiceReplies = useBotStore((s) => s.voiceReplies);
  const setVoiceReplies = useBotStore((s) => s.setVoiceReplies);
  const voiceMode = useBotStore((s) => s.voiceMode);
  const clearVoiceMode = useBotStore((s) => s.clearVoiceMode);
  const voicePrompt = useBotStore((s) => s.voicePrompt);
  const setVoicePrompt = useBotStore((s) => s.setVoicePrompt);
  const voiceModeConfirmed = useBotStore((s) => s.voiceModeConfirmed);
  const setVoiceModeConfirmed = useBotStore((s) => s.setVoiceModeConfirmed);
  const langPromptPending = useBotStore((s) => s.langPromptPending);
  const setLangPromptPending = useBotStore((s) => s.setLangPromptPending);
  const userRole = useAuthStore((s) => s.role);
  const requestVoiceMode = useBotStore((s) => s.requestVoiceMode);
  const messages = useBotStore((s) => s.messages);
  const streaming = useBotStore((s) => s.streaming);
  const error = useBotStore((s) => s.error);

  const t = BOT_STRINGS[lang];
  const { send, cancel, setFeedback, resetChat } = useBotChat();
  const tts = useSpeechSynthesis(lang);
  const [input, setInput] = useState("");

  // Cross-tab sync: mirror state mutations from other tabs so two open
  // panels on the same origin stay consistent (send / done / feedback / reset).
  useEffect(() => {
    return subscribeBot((evt) => {
      const s = useBotStore.getState();
      switch (evt.type) {
        case "reset":
          s.reset();
          break;
        case "send":
          s.appendUser(evt.content);
          break;
        case "done":
          if (evt.content !== undefined) {
            // Late-opening tab: it never saw the token stream, so insert
            // the complete assistant message directly (not just the status
            // flip, which would be a no-op against an unknown draft id).
            s.upsertAssistantMessage(evt.messageId, evt.content, evt.citations ?? []);
          } else {
            s.setDraftStatus(evt.messageId, "done");
          }
          break;
        case "feedback":
          s.setFeedback(evt.messageId, evt.v);
          break;
      }
    });
  }, []);

  const stt = useSpeechRecognition({
    lang,
    onPartial: () => {},
    onFinal: (text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      playAudioFeedback("success");
      lastUserQuestionRef.current = trimmed;
      // STT transcript: sourceLang = user's selected language (not "auto")
      // so a Telugu transcript skips the LLM auto-detect translation call.
      void send(trimmed, lang, (full) => {
        if (voiceReplies) tts.speak(full);
      });
      clearVoiceMode();
    },
  });

  // Auto-start listening when long-press voice mode fires
  useEffect(() => {
    if (voiceMode && open && !stt.listening && stt.supported) {
      stt.start();
      playAudioFeedback("warning");
    }
  }, [voiceMode, open, stt.listening, stt.supported, stt.start]);

  // Auto-speak assistant responses when voiceReplies is on
  const lastAssistant = [...messages].reverse().find(
    (m) => m.role === "assistant" && m.status === "done"
  );
  useEffect(() => {
    if (!voiceReplies || !lastAssistant || tts.speaking) return;
    if (lastSpokenRef.current === lastAssistant.id) return;
    lastSpokenRef.current = lastAssistant.id;
    if (lastAssistant.content.trim()) {
      tts.speak(lastAssistant.content);
    }
  }, [voiceReplies, lastAssistant, tts.speaking, tts.speak]);

  // Stop TTS if user speaks
  useEffect(() => {
    if (stt.listening && tts.speaking) tts.stop();
  }, [stt.listening, tts]);

  // Auto-focus the composer on open (desktop); on close, return focus to
  // the launcher button so keyboard/screen-reader users are never stranded
  // in the detached panel.
  useEffect(() => {
    if (open && !isMobile && !voiceMode) {
      const t = setTimeout(() => inputRef.current?.focus(), 220);
      return () => clearTimeout(t);
    }
    if (!open) {
      // Give the exit animation a beat before stealing focus back.
      const t = setTimeout(() => {
        // Return focus to the floating agent orb (the new bot entry point).
        const orb = document.querySelector<HTMLElement>(
          '[aria-label^="Hold to open the voice assistant"]',
        );
        (orb ?? document.body).focus();
      }, 260);
      return () => clearTimeout(t);
    }
  }, [open, isMobile, voiceMode]);

  // Cmd/Ctrl+J opens the panel (design doc: J, not K — K is the command
  // palette). Esc already closes (effect above).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        useBotStore.getState().toggleOpen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Escape key closes and clears speech
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (stt.listening) stt.stop();
        clearVoiceMode();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, stt.listening, stt.stop, clearVoiceMode, setOpen]);

  // Persist language and voice settings
  useEffect(() => {
    const user = useAuthStore.getState().user;
    if (!user) return;
    fetch("/api/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json", ...api.getHeaders() },
      body: JSON.stringify({ bot_lang: lang, bot_voice_replies: voiceReplies }),
    }).catch(() => {});
  }, [lang, voiceReplies, api]);

  const handleSend = () => {
    if (voiceMode) clearVoiceMode();
    const text = input.trim();
    if (!text) return;
    playAudioFeedback("success");
    lastUserQuestionRef.current = text;
    // Use the user's selected language as sourceLang so Telugu transcripts
    // don't waste a translation call on auto-detection.
    void send(text, lang, (full) => { if (voiceReplies) tts.speak(full); });
    setInput("");
  };

  // Quick-chip / suggestion behavior: SEND IMMEDIATELY (single-tap), not
  // prefill. The prompt is submitted straight to send() — the user's
  // question appears in the thread and the answer streams in, so a tap is
  // one round-trip, not two. Documenting this so it's a conscious choice
  // (prefill + edit would feel faster for power users, but the welcome
  // screen's job is "one tap to an answer," which is the right default for
  // a first-open assistant surface).
  const handleChip = (prompt: string) => {
    if (voiceMode) clearVoiceMode();
    playAudioFeedback("success");
    lastUserQuestionRef.current = prompt;
    void send(prompt, lang, (full) => { if (voiceReplies) tts.speak(full); });
  };

  // Role-scoped quick actions (folded in from the retired AgentConsoleDrawer):
  // these send a tool hint so the server executes the scoped tool and emits
  // `tool_result` / `draft_action` events rendered inline in the thread.
  const handleQuickAction = (prompt: string, tool: AgentToolName) => {
    if (voiceMode) clearVoiceMode();
    playAudioFeedback("success");
    lastUserQuestionRef.current = prompt;
    void send(prompt, lang, (full) => { if (voiceReplies) tts.speak(full); }, { tool });
  };

  const handleRetry = (text: string) => {
    if (voiceMode) clearVoiceMode();
    const q = text || lastUserQuestionRef.current;
    if (!q) return;
    void send(q, lang, (full) => { if (voiceReplies) tts.speak(full); });
  };

  const handleToggleMic = () => {
    if (stt.listening) {
      stt.stop();
      clearVoiceMode();
    } else {
      if (!stt.supported) return;
      playAudioFeedback("warning");
      tts.stop();
      stt.start();
    }
  };

  const handleToggleVoiceReplies = () => {
    if (!tts.supported) return;
    const next = !voiceReplies;
    setVoiceReplies(next);
    if (!next) tts.stop();
  };

  // Reconcile server-side state on every open:
  //  1. hydrate lang / voiceReplies from the caller's profile (the store's
  //     localStorage cache is only the fast-path render; the server is the
  //     source of truth, so a shared browser / fresh tab still gets the
  //     user's saved settings).
  //  2. load the current conversation so a hard refresh does not wipe the
  //     chat history — the bot "remembers" across refreshes and tabs.
  //  3. if a stream was still in flight when the panel last closed, mark
  //     the draft errored and clear the stuck streaming flag.
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!open || hydratedRef.current) return;
    hydratedRef.current = true;
    let cancelled = false;
    const user = useAuthStore.getState().user;
    const token = useAuthStore.getState().token;
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (user) {
      fetch("/api/profile", { headers, cache: "no-store" })
        .then((r) => r.ok ? r.json() : null)
        .then((j) => {
          if (cancelled || !j?.success) return;
          const s = useBotStore.getState();
          if (j.data?.botLang === "en" || j.data?.botLang === "te") s.setLang(j.data.botLang);
          if (typeof j.data?.botVoiceReplies === "boolean") s.setVoiceReplies(j.data.botVoiceReplies);
          // First-open language prompt: only shown once, per user (the
          // server column bot_lang_prompted_at is the source of truth).
          s.setLangPromptPending(!j.data?.botLangPromptedAt);
        })
        .catch(() => {});
    }
    fetch("/api/bot/session/current", { headers, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j?.success || !Array.isArray(j.data?.messages)) return;
        const s = useBotStore.getState();
        s.setMessages(j.data.messages);
        s.setConversationId(j.data.conversationId ?? null);
        // Remember the pagination cursor so "load older" (scroll-up) can
        // fetch the next page of history on demand.
        oldestIdRef.current = j.data.oldestId ?? null;
        hasMoreRef.current = !!j.data.hasMore;
      })
      .catch(() => {});
    const st = useBotStore.getState();
    if (st.streaming) {
      st.messages
        .filter((m) => m.status === "streaming")
        .forEach((m) => st.setDraftStatus(m.id, "error"));
      st.setStreaming(false);
    }
    return () => { cancelled = true; };
  }, [open]);

  // "Load older" — the panel opens with the newest 50 messages (the server
  // default); scrolling to the top fetches the previous page (newest-first
  // `before` cursor) and prepends it. Capped at 3 pages to keep the panel
  // light; older history is still reachable via the API if needed.
  const oldestIdRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current || !hasMoreRef.current || !oldestIdRef.current) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const token = useAuthStore.getState().token;
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/bot/session/current?limit=50&before=${encodeURIComponent(oldestIdRef.current)}`,
        { headers, cache: "no-store" },
      );
      const j = res.ok ? await res.json() : null;
      if (!j?.success || !Array.isArray(j.data?.messages) || j.data.messages.length === 0) return;
      const s = useBotStore.getState();
      // Prepend: older page (newest-first from the API, reversed by the
      // server to oldest-first) goes in front of the current messages.
      const existing = new Set(s.messages.map((m: { id: string }) => m.id));
      const fresh = j.data.messages.filter((m: { id: string }) => !existing.has(m.id));
      if (fresh.length) s.setMessages([...fresh, ...s.messages].slice(-400));
      oldestIdRef.current = j.data.oldestId ?? null;
      hasMoreRef.current = !!j.data.hasMore;
    } catch {
      /* network failure — silently retry on the next scroll-up */
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, []);

  // Persist a one-time language choice (from the first-open prompt) to the
  // server; the profile PUT stamps bot_lang_prompted_at, so the prompt
  // never reappears for this user.
  const persistLangChoice = useCallback(async (l: "en" | "te") => {
    const token = useAuthStore.getState().token;
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    await fetch("/api/profile", {
      method: "PUT",
      headers,
      body: JSON.stringify({ bot_lang: l }),
    }).catch(() => {});
  }, []);

  const [confirmPending, setConfirmPending] = useState(false);
  const handleClose = () => {
    if (stt.listening) stt.stop();
    tts.stop();
    clearVoiceMode();
    // Blur the composer first so the iOS keyboard dismisses before the exit
    // animation starts — otherwise the panel jump causes a visible layout
    // shift on mobile.
    inputRef.current?.blur();
    setOpen(false);
  };

  const phase = stt.listening ? "listening"
              : tts.speaking   ? "speaking"
              : streaming      ? "thinking"
              : "idle";

  const keyboardOffset = isMobile ? vv.keyboardOffset : 0;

  const desktopVariants = {
    closed: { opacity: 0, y: 20, scale: 0.96, transition: { duration: 0.18 } },
    open:   { opacity: 1, y: 0,  scale: 1,    transition: { type: "spring" as const, stiffness: 320, damping: 30 } },
  };
  const mobileVariants = {
    closed: { opacity: 0, y: "100%", transition: { duration: 0.22 } },
    open:   { opacity: 1, y: 0,      transition: { type: "spring" as const, stiffness: 300, damping: 34 } },
  };

  const panelStyle: React.CSSProperties = isMobile
    ? {
        height: `calc(100dvh - ${keyboardOffset}px)`,
        bottom: keyboardOffset,
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }
    : {};

  const variants = isMobile ? mobileVariants : desktopVariants;

  return (
    <motion.div
      key={isMobile ? "mobile" : "desktop"}
      initial="closed"
      animate={open ? "open" : "closed"}
      variants={variants}
      style={panelStyle}
      className={[
        "fixed z-[100] flex flex-col overflow-hidden",
        "bg-bg-elevated/98 backdrop-blur-2xl border border-border shadow-[0_24px_64px_rgba(0,0,0,0.5)]",
        "mb-[env(safe-area-inset-bottom)]",
        isMobile
          ? "inset-x-0 bottom-0 rounded-t-2xl"
          : "right-4 bottom-4 w95 max-w-[calc(100vw-2rem)] h-[min(640px,80vh)] rounded-2xl",
        open ? "" : "pointer-events-none",
      ].join(" ")}
      role="dialog"
      aria-modal="false"
      aria-label={t.title}
      aria-hidden={!open}
    >
      <ListeningParticles active={stt.listening} />

      {isMobile && (
        <div className="pt-2 pb-1 flex justify-center relative z-10" aria-hidden>
          <div className="size-20 rounded-full bgborder" />
        </div>
      )}

      <BotHeader
        t={t}
        lang={lang}
        onLangChange={(l) => { setLang(l); tts.stop(); }}
        phase={phase}
        listening={stt.listening}
        speaking={tts.speaking}
        streaming={streaming}
        hasMessages={messages.length > 0}
        voiceReplies={voiceReplies}
        ttsSupported={tts.supported}
        onToggleVoiceReplies={handleToggleVoiceReplies}
        onNewChat={() => {
          // Two-tap destructive action: first tap surfaces a visible
          // confirm row, second tap (within 4s) actually clears.
          const st = useBotStore.getState();
          if (st.messages.length === 0) return;
          if (!confirmPending) {
            setConfirmPending(true);
            window.setTimeout(() => setConfirmPending(false), 4000);
            return;
          }
          setConfirmPending(false);
          resetChat();
          tts.stop();
        }}
        onClose={handleClose}
      />

      <div
        role="group"
        aria-label="Role quick actions"
        className="relative z-10 flex flex-wrap gap-1.5 border-b border-border bg-bg-elevated/40 px-3 py-2"
      >
        <button
          type="button"
          disabled={streaming}
          onClick={() =>
            handleQuickAction(
              "What is pending for me, including any circulars I haven't noted yet?",
              "get_pending_items",
            )
          }
          className="surface-card inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary disabled:opacity-50"
        >
          <Clock className="size-3.5" aria-hidden="true" />
          Pending &amp; Circulars
        </button>
        <button
          type="button"
          disabled={streaming}
          onClick={() => {
            const pathname =
              typeof window !== "undefined" ? window.location.pathname : "/";
            handleQuickAction(
              `Why is ${pathname} blocked or what is the next stage?`,
              "explain_workflow_status",
            );
          }}
          className="surface-card inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary disabled:opacity-50"
        >
          <HelpCircle className="size-3.5" aria-hidden="true" />
          Why Is This Blocked?
        </button>
      </div>

      {(error || stt.error === "permission") && (
        <div className="surface-card relative z-10 px-3 py-2 text-xs bg-rose-500/10 text-action-danger">
          {stt.error === "permission"
            ? "Microphone permission denied. Enable it in your browser settings to use voice."
            : error?.startsWith("HTTP 401")
              ? "Session expired. Please sign in again."
              : /RAG_UNAVAILABLE/.test(error ?? "")
                ? t.errorRagUnavailable
                : /RATE_LIMITED|HTTP 429/.test(error ?? "")
                  ? t.errorRateLimit
                  : error?.startsWith("HTTP")
                    ? t.errorNetwork
                    : t.errorGeneric}
        </div>
      )}

      {!stt.supported && isMobile && (
        <div className="surface-card relative z-10 px-3 py-1.5 text-xs text-text-muted bg-bg-elevated">
          {t.micUnsupported}
        </div>
      )}

      {voicePrompt && !voiceModeConfirmed && (
        <div
          role="status"
          aria-live="polite"
          className="surface-card relative z-10 mx-3 mb-1 bg-bg-elevated px-3 py-2 text-xs text-text-secondary"
        >
          <div className="flex items-center justify-between gap-2">
            <span>Voice mode uses your microphone. Enable it?</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  requestVoiceMode();
                  setVoiceModeConfirmed(true);
                  setVoicePrompt(false);
                }}
                className="text-action-success hover:underline underline-offset-2"
              >
                Enable
              </button>
              <button
                onClick={() => {
                  setVoiceModeConfirmed(true); // remember: don't ask again
                  setVoicePrompt(false);
                }}
                className="text-text-muted hover:text-text-primary"
                aria-label="Not now"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      {langPromptPending && messages.length === 0 && (
        <div
          role="group"
          aria-label="Choose your language"
          className="surface-card relative z-10 mx-3 my-2 bg-bg-elevated p-3"
        >
          <p className="text-xs font-medium text-text-primary mb-2">
            Choose your language
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setLang("en");
                setLangPromptPending(false);
                // Persist the choice (and mark the prompt as shown) via the
                // profile PUT — one call covers both.
                void persistLangChoice("en");
              }}
              className="surface-card px-3 py-2 text-xs hover:bg-bg-base transition active:scale-[0.98]"
            >
              English
            </button>
            <button
              onClick={() => {
                setLang("te");
                setLangPromptPending(false);
                void persistLangChoice("te");
              }}
              className="surface-card px-3 py-2 text-xs hover:bg-bg-base transition active:scale-[0.98]"
            >
              తెలుగు
            </button>
          </div>
          <p className="text-xs text-text-muted mt-2">
            You can change this anytime from the language icon above.
          </p>
        </div>
      )}

      {confirmPending && (
        <div
          role="alert"
          aria-live="assertive"
          className="surface-card relative z-10 mx-3 my-1.5 flex items-center justify-between gap-2 bg-amber-500/10 px-3 py-2 text-xs text-action-warning"
        >
          <span>Start a new chat? Your current history will be cleared.</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setConfirmPending(false);
                resetChat();
                tts.stop();
              }}
              className="text-action-warning hover:underline underline-offset-2"
            >
              Clear
            </button>
            <button
              onClick={() => setConfirmPending(false)}
              className="text-text-muted hover:text-text-primary"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <BotMessages
        t={t}
        onFeedback={setFeedback}
        onRetry={handleRetry}
        onChip={handleChip}
        interim={stt.interim}
        listening={stt.listening}
        role={userRole}
        onScrollToTop={loadOlder}
        loadingOlder={loadingOlder}
      />

      <BotComposer
        ref={inputRef}
        t={t}
        value={input}
        onChange={setInput}
        onSend={handleSend}
        onStop={cancel}
        listening={stt.listening}
        streaming={streaming}
        micSupported={stt.supported}
        onToggleMic={handleToggleMic}
        micRemainingSeconds={stt.remainingSeconds}
      />
    </motion.div>
  );
}
