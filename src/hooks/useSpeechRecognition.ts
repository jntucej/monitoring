"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BotLang } from "@/lib/rag/config";
import { LANGS } from "@/lib/rag/config";

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent {
  error?: string;
}
interface SR extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
}

interface SpeechRecognitionCtor {
  new (): SR;
}

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface UseSpeechRecognitionOpts {
  lang: BotLang;
  onFinal?: (transcript: string) => void;
  onPartial?: (transcript: string) => void;
  silenceMs?: number;
  maxDurationMs?: number;
}

export function useSpeechRecognition({
  lang, onFinal, onPartial, silenceMs = 1400, maxDurationMs = 30_000,
}: UseSpeechRecognitionOpts) {
  const supported = typeof window !== "undefined" && !!getCtor();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interim, setInterim] = useState("");
  // Countdown (seconds) shown in the last few seconds of a hard-capped
  // recording, so the user knows the mic will stop at 0 instead of
  // silently cutting off mid-sentence.
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  const recRef = useRef<SR | null>(null);
  const finalRef = useRef("");
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const onFinalRef = useRef(onFinal);
  const onPartialRef = useRef(onPartial);
  useEffect(() => { onFinalRef.current = onFinal; }, [onFinal]);
  useEffect(() => { onPartialRef.current = onPartial; }, [onPartial]);

  const clearTimers = useCallback(() => {
    if (silenceTimer.current) { clearTimeout(silenceTimer.current); silenceTimer.current = null; }
    if (hardTimer.current) { clearTimeout(hardTimer.current); hardTimer.current = null; }
    if (watchdogTimer.current) { clearTimeout(watchdogTimer.current); watchdogTimer.current = null; }
    if (countdownTimer.current) { clearInterval(countdownTimer.current); countdownTimer.current = null; }
    setRemainingSeconds(null);
  }, []);

  const armSilence = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    silenceTimer.current = setTimeout(() => {
      try { recRef.current?.stop(); } catch {}
    }, silenceMs);
  }, [silenceMs]);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) { setError("unsupported"); return; }

    try { recRef.current?.abort(); } catch {}
    clearTimers();

    const rec = new Ctor();
    rec.lang = LANGS[lang].stt;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    finalRef.current = "";
    setInterim("");
    setError(null);

    rec.onstart = () => {
      setListening(true);
      // Disarm the watchdog now that the recognizer has actually started —
      // onend/onerror will own the terminate path from here on.
      if (watchdogTimer.current) {
        clearTimeout(watchdogTimer.current);
        watchdogTimer.current = null;
      }
    };

    rec.onresult = (e) => {
      armSilence();
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript;
        else interimText += r[0].transcript;
      }
      const shown = interimText.trim();
      setInterim(shown);
      onPartialRef.current?.(shown);
    };

    rec.onerror = (e) => {
      const err = e?.error;
      if (err !== "no-speech" && err !== "aborted") {
        if (err === "not-allowed" || err === "service-not-allowed") setError("permission");
        else setError(err || "error");
      }
      // Terminate regardless of browser onend reliability. Browsers (notably
      // WebKit/Safari and backgrounded tabs) sometimes swallow the stop,
      // leaving onend — and therefore setListening(false) — from firing.
      // Resetting state here guarantees the mic stream and the LISTENING
      // indicator always close; onend will run (or not) without harm.
      clearTimers();
      setListening(false);
      setInterim("");
    };

    rec.onend = () => {
      clearTimers();
      setListening(false);
      const text = finalRef.current.trim();
      setInterim("");
      if (text) onFinalRef.current?.(text);
    };

    recRef.current = rec;
    try {
      rec.start();
      const startedAt = Date.now();
      hardTimer.current = setTimeout(() => {
        try { recRef.current?.stop(); } catch {}
      }, maxDurationMs);
      // Watchdog: if rec.start() succeeded but onstart/onend never fire
      // (browser swallowed the recognizer), force-close the listening state
      // so the mic stream and LISTENING indicator cannot hang indefinitely.
      // 4s comfortably exceeds a normal onstart while still bounding the
      // stuck-mic window. Idempotent with onend/onerror (both set false).
      watchdogTimer.current = setTimeout(() => {
        setListening(false);
        setInterim("");
        try { recRef.current?.abort(); } catch {}
      }, 4000);
      // Countdown: show the last 5 seconds (or the whole window if under
      // 5s) so a silent cutoff is never silent.
      const COUNTDOWN_FROM = Math.min(5000, maxDurationMs);
      countdownTimer.current = setInterval(() => {
        const elapsedMs = Date.now() - startedAt;
        const remaining = Math.max(0, maxDurationMs - elapsedMs);
        setRemainingSeconds(remaining <= COUNTDOWN_FROM ? Math.ceil(remaining / 1000) : null);
        if (remaining <= 0) {
          clearInterval(countdownTimer.current as ReturnType<typeof setInterval>);
          countdownTimer.current = null;
        }
      }, 250);
    } catch {
      setError("start-failed");
      setListening(false);
    }
  }, [lang, armSilence, clearTimers, maxDurationMs]);

  const stop = useCallback(() => {
    clearTimers();
    try { recRef.current?.stop(); } catch {}
  }, [clearTimers]);

  // The recognizer's onstart is unreliable on WebKit/Safari and in
  // backgrounded tabs — `rec.start()` can succeed silently while onstart
  // never fires, leaving the mic stream and the LISTENING indicator
  // hanging. The 4s watchdog covers the normal case; this second, longer
  // watchdog covers the case where onstart fired but onend never does
  // (e.g. the tab was backgrounded mid-utterance). Both are idempotent
  // with onend/onerror (all three just set listening=false).
  const stuckWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!listening) return;
    stuckWatchdogRef.current = setTimeout(() => {
      setListening(false);
      setInterim("");
      try { recRef.current?.abort(); } catch {}
    }, 60_000);
    return () => {
      if (stuckWatchdogRef.current) {
        clearTimeout(stuckWatchdogRef.current);
        stuckWatchdogRef.current = null;
      }
    };
  }, [listening]);

  // Hard cap: if listening ever stays true past 90s (any edge case),
  // force-close it so the mic stream is never held indefinitely.
  useEffect(() => {
    if (!listening) return;
    const t = setTimeout(() => {
      try { recRef.current?.stop(); } catch {}
      clearTimers();
      setListening(false);
      setInterim("");
    }, 90_000);
    return () => clearTimeout(t);
  }, [listening, clearTimers]);

  useEffect(() => () => {
    clearTimers();
    try { recRef.current?.abort(); } catch {}
  }, [clearTimers]);

  return { supported, listening, error, interim, remainingSeconds, start, stop };
}
