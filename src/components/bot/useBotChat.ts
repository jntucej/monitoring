"use client";
import { errMsg } from "@/lib/err-msg";
import { useCallback, useEffect, useRef } from "react";
import { useBotStore, type Citation } from "./store";
import { useApi } from "@/hooks/useApi";
import { useAuthStore, tokenStorage } from "@/stores/authStore";
import { broadcastBot } from "./crossTab";
import type { AgentToolName } from "@/lib/agent/toolGateway";

const FLUSH_MS = 33;

export function useBotChat() {
  const api = useApi();

  const lang = useBotStore((s) => s.lang);
  const conversationId = useBotStore((s) => s.conversationId);
  const appendUser = useBotStore((s) => s.appendUser);
  const appendDraft = useBotStore((s) => s.appendDraft);
  const setDraftContent = useBotStore((s) => s.setDraftContent);
  const setDraftCitations = useBotStore((s) => s.setDraftCitations);
  const setDraftStatus = useBotStore((s) => s.setDraftStatus);
  const setToolData = useBotStore((s) => s.setToolData);
  const setDraftAction = useBotStore((s) => s.setDraftAction);
  const setConversationId = useBotStore((s) => s.setConversationId);
  const setStreaming = useBotStore((s) => s.setStreaming);
  const setError = useBotStore((s) => s.setError);

  const abortRef = useRef<AbortController | null>(null);
  const inflightRef = useRef<boolean>(false);

  // Abort any in-flight stream on unmount and reconcile the store so a
  // closed-mid-stream panel never leaves `streaming: true` (which would pin
  // the composer in "Stop" mode on the next open). Also mark the abandoned
  // draft as errored so the reopened panel shows the truth, not a ghost.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      const st = useBotStore.getState();
      if (st.streaming) {
        st.messages
          .filter((m) => m.status === "streaming")
          .forEach((m) => st.setDraftStatus(m.id, "error"));
        st.setStreaming(false);
      }
    };
  }, []);

  const send = useCallback(async (
    raw: string,
    sourceLang: "auto" | "en" | "te" = "auto",
    onDone?: (fullText: string) => void,
    options?: { tool?: AgentToolName },
  ) => {
    const text = raw.trim();
    if (!text || inflightRef.current) return;

    // Read the token from both the live Zustand store AND the on-disk
    // tokenStorage. The store's `token` field is hydrated from tokenStorage
    // in `onRehydrateStorage`, but that runs *after* store creation — a
    // first-paint send (suggested-prompt click or queued agent message)
    // can race the rehydrate and see `token: null` even when the user is
    // logged in. Falling back to tokenStorage.get() eliminates the false
    // "unauthenticated" banner.
    const token = useAuthStore.getState().token ?? tokenStorage.get().token;
    if (!token) { setError("unauthenticated"); return; }

    inflightRef.current = true;
    setError(null);
    setStreaming(true);

    appendUser(text);
    const draftId = appendDraft();
    broadcastBot({ type: "send", content: text });

    const ac = new AbortController();
    abortRef.current = ac;

    let acc = "";
    let lastFlush = 0;
    let pending: ReturnType<typeof setTimeout> | null = null;
    let sawStreamError = false;

    const flush = (force = false) => {
      const now = performance.now();
      if (!force && now - lastFlush < FLUSH_MS) {
        if (!pending) {
          pending = setTimeout(() => { pending = null; flush(true); }, FLUSH_MS);
        }
        return;
      }
      lastFlush = now;
      setDraftContent(draftId, acc);
    };

    try {
      const authState = useAuthStore.getState();
      const pathname = typeof window !== "undefined" ? window.location.pathname : "/";
      const res = await fetch("/api/bot/chat", {
        method: "POST",
        headers: { "content-type": "application/json", ...api.getHeaders() },
        body: JSON.stringify({
          message: text,
          conversationId,
          lang,
          sourceLang,
          activeConsoleRole: authState.role ?? authState.user?.role ?? undefined,
          entityContext: { pathname },
          ...(options?.tool ? { tool: options.tool } : {}),
        }),
        signal: ac.signal,
      });

      if (!res.ok || !res.body) {
        // Surface specific, actionable error codes (RAG_UNAVAILABLE →
        // "KB is offline", 429 → "rate limited") instead of a generic
        // "something went wrong" — the bot-strings banner in BotPanel
        // matches on these.
        const bodyText = await res.text().catch(() => "");
        let code: string | null = null;
        try {
          const j = JSON.parse(bodyText || "{}");
          if (j?.error?.code && typeof j.error.code === "string") code = j.error.code;
        } catch { /* non-JSON body — fall through to status-based mapping */ }
        if (!code) {
          if (res.status === 429) code = "RATE_LIMITED";
          else if (res.status === 503) code = "RAG_UNAVAILABLE";
        }
        const error = new Error(`HTTP ${res.status}${code ? ` [${code}]` : ""}${bodyText ? `: ${bodyText.slice(0, 120)}` : ""}`) as Error & { code?: string };
        error.code = code ?? undefined;
        throw error;
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let cites: Citation[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const frames = buf.split("\n\n");
        buf = frames.pop() ?? "";

        for (const frame of frames) {
          const ev = /^event:\s*(.+)$/m.exec(frame)?.[1];
          const dataLine = /^data:\s*(.+)$/m.exec(frame)?.[1];
          if (!ev || !dataLine) continue;

          let data: any;
          try { data = JSON.parse(dataLine); } catch { continue; }

          if (ev === "meta") {
            if (data.conversationId) setConversationId(data.conversationId);
            cites = data.citations ?? [];
          } else if (ev === "token") {
            acc += data.delta ?? "";
            flush();
          } else if (ev === "tool_result") {
            setToolData(draftId, data?.data ?? data);
          } else if (ev === "draft_action") {
            setDraftAction(draftId, data);
          } else if (ev === "error") {
            acc += `\n\n[error: ${data.message ?? "unknown"}]`;
            flush(true);
            sawStreamError = true;
          }
        }
      }

      if (pending) { clearTimeout(pending); pending = null; }
      flush(true);
      setDraftCitations(draftId, cites);
      // A mid-stream error event means the LLM aborted after partial output —
      // mark the draft errored so the retry button appears instead of a
      // silently-buried failure.
      setDraftStatus(draftId, sawStreamError ? "error" : "done");
      if (!sawStreamError) {
        broadcastBot({ type: "done", messageId: draftId, content: acc || undefined, citations: cites.length ? cites : undefined });
        onDone?.(acc);
      }
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") {
        setDraftStatus(draftId, "done");
      } else {
        const msg = errMsg(err) ?? "unknown_error";
        setError(msg);
        setDraftContent(draftId, acc || "");
        setDraftStatus(draftId, "error");
      }
    } finally {
      if (pending) clearTimeout(pending);
      inflightRef.current = false;
      setStreaming(false);
      abortRef.current = null;
    }
  }, [
    conversationId, lang, appendUser, appendDraft, setDraftContent,
    setDraftCitations, setDraftStatus, setToolData, setDraftAction,
    setConversationId, setStreaming, setError, api,
  ]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const setFeedback = useCallback(async (msgId: string, feedback: -1 | 1) => {
    const store = useBotStore.getState();
    const msg = store.messages.find((m) => m.id === msgId);
    store.setFeedback(msgId, feedback);
    broadcastBot({ type: "feedback", messageId: msgId, v: feedback });
    if (!msg?.dbId) return;
    try {
      await fetch("/api/bot/feedback", {
        method: "POST",
        headers: { "content-type": "application/json", ...api.getHeaders() },
        body: JSON.stringify({ messageId: msg.dbId, feedback }),
      });
    } catch {}
  }, [api]);

  const resetChat = useCallback(() => {
    useBotStore.getState().reset();
    broadcastBot({ type: "reset" });
  }, []);

  return { send, cancel, setFeedback, resetChat };
}
