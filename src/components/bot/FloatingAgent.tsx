"use client";
/**
 * FloatingAgent — draggable, long-press-activated glassmorphism overlay that
 * hosts a 3-mode (LISTENING / THINKING / SPEAKING) 3D particle visualizer.
 *
 * Based on /Users/akarsh/Downloads/jarvis_floating_agent_react_app.tsx
 * and wired into CEJOS's existing bot lifecycle via:
 *   - useBotStore (streaming, messages, voice mode)
 *   - useSpeechRecognition (STT: interim transcript + listening flag)
 *   - useSpeechSynthesis (TTS: speaking flag)
 *
 * The existing BotPanel / API routes / tool execution / memory / auth stay
 * untouched — this is a pure UI presentation layer that floats above the
 * app at z-9999 and drives the bot's existing lifecycle.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { X, MessageSquare, Sparkles, Bell } from "lucide-react";
import { useBotStore, type BotMsg } from "./store";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useAuthStore } from "@/stores/authStore";
import { FacultySmartInbox } from "./FacultySmartInbox";
import { useFloatingAgent } from "./FloatingAgentContext";

// The real chat panel (messages, composer, voice) — heavy, so it only loads
// when the user actually opens the overlay. Driven by the same store the
// rest of the app uses; the floating agent is just its new presentation.
const BotPanel = dynamic(() => import("./BotPanel").then((m) => m.BotPanel), {
  ssr: false,
  loading: () => (
    <div className="m-3 h-40 w-full animate-pulse rounded-2xl bg-white/5" />
  ),
});

// UCEJ Neural Chat Interface — replaces BotPanel for chat view
const UcejChatView = dynamic(
  () => import("./UcejChatView").then((m) => m.UcejChatView),
  {
    ssr: false,
    loading: () => (
      <div className="m-3 h-40 w-full animate-pulse rounded-2xl bg-white/5" />
    ),
  }
);

// Executive action inbox (Principal / Vice Principal) — role-scoped BFF.
const ExecutiveSmartInbox = dynamic(
  () => import("./ExecutiveSmartInbox").then((m) => m.ExecutiveSmartInbox),
  {
    ssr: false,
    loading: () => (
      <div className="m-3 h-40 w-full animate-pulse rounded-2xl bg-white/5" />
    ),
  }
);

type Mode = "LISTENING" | "THINKING" | "SPEAKING" | "IDLE";

/* ---------------------------------------------------------------------------
 * 3D Particle Engine — ported from jarvis_floating_agent_react_app.tsx
 * ~2,400 particles, smooth weight-blended morphs between three geometries:
 *   LISTENING: warm amber Fibonacci sphere with breathing + surface ripples
 *   THINKING:  electric violet 3D Lissajous ribbon curves
 *   SPEAKING:  velvety magenta organic sphere with rim lighting + falling
 *              vocal dust
 * ------------------------------------------------------------------------- */

function JarvisParticleCanvas({
  mode,
  audioLevel,
}: {
  mode: Mode;
  audioLevel: number | null | (() => number | null);
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<Mode>(mode);
  const audioRef = useRef<number | null | (() => number | null)>(audioLevel);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const PARTICLE_COUNT = 2400;
    const DUST_COUNT = 180;
    const goldenRatio = (1 + Math.sqrt(5)) / 2;

    const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const t = i / PARTICLE_COUNT;
      const inclination = Math.acos(1 - 2 * t);
      const azimuth = (2 * Math.PI * i) / goldenRatio;
      const sx = Math.sin(inclination) * Math.cos(azimuth);
      const sy = Math.sin(inclination) * Math.sin(azimuth);
      const sz = Math.cos(inclination);
      return {
        sx, sy, sz,
        radialJitter: 0.74 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        speed: 0.55 + Math.random() * 0.85,
        size: 0.75 + Math.random() * 1.25,
        strandIndex: i % 5,
        strandParam: (i / PARTICLE_COUNT) * Math.PI * 2,
        x: sx * 100, y: sy * 100, z: sz * 100,
      };
    });

    const resetDust = (d: Record<string, number>, initial = false) => {
      const angle = Math.random() * Math.PI * 2;
      const spread = Math.random() * 0.65;
      d.x = Math.cos(angle) * spread * 92;
      d.z = Math.sin(angle) * spread * 92;
      d.y = initial ? 85 + Math.random() * 110 : 80 + Math.random() * 20;
      d.vy = 0.45 + Math.random() * 0.85;
      d.vx = (Math.random() - 0.5) * 0.25;
      d.life = initial ? Math.random() : 0;
      d.maxLife = 0.8 + Math.random() * 0.65;
      d.size = 0.65 + Math.random() * 1.25;
    };

    const dustParticles = Array.from({ length: DUST_COUNT }, () => {
      const d: Record<string, number> = {};
      resetDust(d, true);
      return d;
    });

    const weights = {
      LISTENING: modeRef.current === "LISTENING" ? 1 : 0,
      THINKING: modeRef.current === "THINKING" ? 1 : 0,
      SPEAKING: modeRef.current === "SPEAKING" ? 1 : 0,
    };
    // IDLE: all three weights decay to 0 → particles settle into a dim,
    // static resting state (no active geometry), which is the visual cue
    // that the recognizer has stopped.

    let smoothedAudio = 0.2;
    let animId = 0;
    let lastTime = performance.now();

    const handleResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = parent.getBoundingClientRect();
      const size = Math.max(260, Math.min(rect.width, rect.height));
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener("resize", handleResize);

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const organicDisplacement = (x: number, y: number, z: number, time: number, amp: number) => {
      const w1 = Math.sin(x * 3.3 + time * 3.1) * Math.cos(y * 2.9 - time * 2.4);
      const w2 = Math.sin(z * 3.6 + time * 4.2) * 0.6;
      const w3 = Math.cos((x + y + z) * 4.4 - time * 4.8) * 0.35;
      return (w1 + w2 + w3) * (0.055 + amp * 0.16);
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const time = now * 0.001;
      const activeMode = modeRef.current;

      let targetAmp =
        typeof audioRef.current === "function" ? audioRef.current() : audioRef.current;
      if (targetAmp === null || targetAmp === undefined) {
        if (activeMode === "LISTENING") {
          targetAmp = 0.14 + Math.sin(time * 2.3) * 0.06 + Math.sin(time * 5.4) * 0.04;
        } else if (activeMode === "THINKING") {
          targetAmp = 0.32 + Math.sin(time * 3.6) * 0.14;
        } else if (activeMode === "IDLE") {
          targetAmp = 0.04;
        } else {
          const syllable = Math.max(0, Math.sin(time * 9.2) * Math.cos(time * 4.1));
          targetAmp = 0.24 + syllable * 0.66;
        }
      }
      smoothedAudio = lerp(smoothedAudio, targetAmp, 0.16);

      const morphRate = 4.4 * dt;
      weights.LISTENING = lerp(weights.LISTENING, activeMode === "LISTENING" ? 1 : 0, morphRate);
      weights.THINKING = lerp(weights.THINKING, activeMode === "THINKING" ? 1 : 0, morphRate);
      weights.SPEAKING = lerp(weights.SPEAKING, activeMode === "SPEAKING" ? 1 : 0, morphRate);

      const wL = weights.LISTENING;
      const wT = weights.THINKING;
      const wS = weights.SPEAKING;

      const cssSize = canvas.clientWidth || 360;
      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const baseRadius = cssSize * 0.285;
      const fov = cssSize * 1.15;

      ctx.clearRect(0, 0, cssSize, cssSize);

      const coreGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.08, cx, cy, baseRadius * 1.4);
      const rCore = Math.round(229 * wL + 129 * wT + 192 * wS);
      const gCore = Math.round(169 * wL + 140 * wT + 108 * wS);
      const bCore = Math.round(109 * wL + 248 * wT + 155 * wS);
      coreGrad.addColorStop(0, `rgba(${rCore}, ${gCore}, ${bCore}, ${0.15 + smoothedAudio * 0.08})`);
      coreGrad.addColorStop(0.6, `rgba(${rCore}, ${gCore}, ${bCore}, 0.04)`);
      coreGrad.addColorStop(1, "rgba(7, 11, 20, 0)");
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, cssSize, cssSize);

      const rotY = time * (0.28 + wT * 0.48);
      const rotX = Math.sin(time * 0.35) * 0.22;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];

        const breath = 1 + Math.sin(time * 1.9 + p.phase * 0.4) * 0.045 + smoothedAudio * 0.13;
        const rListen = baseRadius * p.radialJitter * breath;
        const lx = p.sx * rListen + Math.sin(time * p.speed + p.phase) * 4.2;
        const ly = p.sy * rListen + Math.cos(time * p.speed + p.phase) * 4.2;
        const lz = p.sz * rListen + Math.sin(time * 0.9 + p.phase) * 4.2;

        const u = p.strandParam + time * 1.15;
        const sIdx = p.strandIndex;
        const spread = (sIdx - 2) * 0.16;
        const tx =
          Math.sin(u * 2 + spread) * baseRadius * 1.08 +
          Math.cos(u * 3 - time * 1.4) * (baseRadius * 0.22);
        const ty =
          Math.sin(u * 3 + sIdx * 0.55 + time * 0.8) * (baseRadius * 0.58) +
          Math.cos(u * 2 + spread) * (baseRadius * 0.18);
        const tz =
          Math.cos(u * 2 + spread) * baseRadius * 0.85 +
          Math.sin(u * 4 + time) * (baseRadius * 0.15);

        const disp = organicDisplacement(p.sx, p.sy, p.sz, time, smoothedAudio);
        const rSpeak = baseRadius * (0.94 + disp);
        const spx = p.sx * rSpeak;
        const spy = p.sy * rSpeak;
        const spz = p.sz * rSpeak;

        const bx = lx * wL + tx * wT + spx * wS;
        const by = ly * wL + ty * wT + spy * wS;
        const bz = lz * wL + tz * wT + spz * wS;

        const rx = bx * cosY - bz * sinY;
        const rz1 = bx * sinY + bz * cosY;
        const ry = by * cosX - rz1 * sinX;
        const rz = by * sinX + rz1 * cosX;

        p.x = rx;
        p.y = ry;
        p.z = rz;
      }

      particles.sort((a, b) => b.z - a.z);

      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        const perspective = fov / (fov + p.z);
        const screenX = cx + p.x * perspective;
        const screenY = cy + p.y * perspective;

        const depthNorm = Math.max(0, Math.min(1, (baseRadius - p.z) / (baseRadius * 2)));
        const radialDist = Math.hypot(p.x, p.y) / baseRadius;
        const rimBoost = Math.pow(Math.min(1.2, radialDist), 1.8) * 0.45;

        const r = Math.round(229 * wL + 167 * wT + (112 + rimBoost * 105) * wS);
        const g = Math.round(169 * wL + 139 * wT + (41 + rimBoost * 80) * wS);
        const b = Math.round(109 * wL + 250 * wT + (82 + rimBoost * 95) * wS);

        const alpha = Math.min(
          0.92,
          (0.14 + depthNorm * 0.52 + rimBoost * 0.34) * (0.85 + smoothedAudio * 0.25),
        );
        const radius = Math.max(0.45, p.size * perspective * (0.85 + depthNorm * 0.42));

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (wS > 0.04) {
        for (let i = 0; i < DUST_COUNT; i++) {
          const d = dustParticles[i];
          d.y += d.vy * (0.7 + smoothedAudio * 1.45);
          d.x += d.vx + Math.sin(time * 3 + i) * 0.16;
          d.life += dt * 0.65;

          if (d.life >= d.maxLife || d.y > baseRadius * 1.75) {
            resetDust(d, false);
          }

          const perspective = fov / (fov + d.z);
          const sx = cx + d.x * perspective;
          const sy = cy + d.y * perspective;
          const fade = Math.sin((d.life / d.maxLife) * Math.PI);
          const dustAlpha = fade * wS * 0.85;

          ctx.fillStyle = `rgba(240, 171, 252, ${dustAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, d.size * perspective, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = "source-over";
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
}

/* ---------------------------------------------------------------------------
 * Miniature live particle core inside the docked orb
 * ------------------------------------------------------------------------- */

function MiniOrbPreview() {
  const miniRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = miniRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = 48 * dpr;
    canvas.height = 48 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let animId = 0;
    const render = (now: number) => {
      const time = now * 0.001;
      ctx.clearRect(0, 0, 48, 48);

      const grad = ctx.createRadialGradient(24, 24, 2, 24, 24, 21);
      grad.addColorStop(0, "rgba(167, 139, 250, 0.55)");
      grad.addColorStop(0.55, "rgba(129, 140, 248, 0.25)");
      grad.addColorStop(1, "rgba(7, 11, 20, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 48, 48);

      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + time * 1.4;
        const r = 11 + Math.sin(a * 3 + time * 2.5) * 2.4;
        const px = 24 + Math.cos(a) * r;
        const py = 24 + Math.sin(a * 1.2) * (r * 0.85);
        ctx.fillStyle = i % 2 === 0 ? "rgba(229, 169, 109, 0.9)" : "rgba(192, 108, 155, 0.9)";
        ctx.beginPath();
        ctx.arc(px, py, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  return <canvas ref={miniRef} className="w-full h-full block pointer-events-none" />;
}

/* ---------------------------------------------------------------------------
 * Live mic amplitude via Web Audio AnalyserNode (LISTENING reactivity)
 * ------------------------------------------------------------------------- */

/**
 * Live mic amplitude via Web Audio AnalyserNode (LISTENING reactivity).
 *
 * Returns a *stable* function (not a fresh number every frame) so callers can
 * pass it to a canvas's render loop without triggering React re-renders. The
 * canvas's `useEffect` reads the function's value each frame.
 */
function useMicLevel(enabled: boolean) {
  const levelRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRef.current = null;
      levelRef.current = null;
      return;
    }
    if (typeof window === "undefined" || !navigator.mediaDevices) return;

    let cancelled = false;
    let ac: AudioContext | null = null;
    let stream: MediaStream | null = null;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        ac = new AudioContext();
        const src = ac.createMediaStreamSource(stream);
        const analyser = ac.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const sample = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          levelRef.current = Math.min(1, (sum / data.length / 255) * 2.5);
          animRef.current = requestAnimationFrame(sample);
        };
        sample();
      } catch {
        /* mic permission denied — stay null, engine falls back to synthetic */
      }
    })();

    return () => {
      cancelled = true;
      if (animRef.current) cancelAnimationFrame(animRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      ac?.close().catch(() => {});
      levelRef.current = null;
    };
  }, [enabled]);

  // Stable identity — only the ref changes, never the function itself.
  const readLevel = useCallback(() => levelRef.current, []);
  return readLevel;
}

/* ---------------------------------------------------------------------------
 * Drag + 500ms long-press for the docked orb
 * ------------------------------------------------------------------------- */

const LONG_PRESS_MS = 500;
const DRAG_THRESHOLD_PX = 6;
const CIRCUMFERENCE = 2 * Math.PI * 30;

function useOrbDrag({
  onTap,
  onLongPress,
  enabled,
}: {
  onTap: () => void;
  onLongPress: () => void;
  enabled: boolean;
}) {
  const [orbPos, setOrbPos] = useState<{ x: number; y: number } | null>(null);
  const [pressProgress, setPressProgress] = useState(0);
  const [showHint, setShowHint] = useState(false);

  const orbWrapperRef = useRef<HTMLDivElement | null>(null);
  const pressStartRef = useRef<number | null>(null);
  const pressFrameRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });
  const orbStartPosRef = useRef({ x: 0, y: 0 });
  const hasActivatedRef = useRef(false);

  const resetPress = useCallback(() => {
    pressStartRef.current = null;
    if (pressFrameRef.current) {
      cancelAnimationFrame(pressFrameRef.current);
      pressFrameRef.current = null;
    }
    setPressProgress(0);
  }, []);

  const tickLongPress = useCallback(
    (now: number) => {
      if (!pressStartRef.current || isDraggingRef.current || hasActivatedRef.current) return;
      const elapsed = now - pressStartRef.current;
      const ratio = Math.min(1, elapsed / LONG_PRESS_MS);
      setPressProgress(ratio);
      if (ratio >= 1) {
        hasActivatedRef.current = true;
        navigator.vibrate?.(30);
        resetPress();
        onLongPress();
        return;
      }
      pressFrameRef.current = requestAnimationFrame(tickLongPress);
    },
    [onLongPress, resetPress],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
      if (orbWrapperRef.current) {
        const rect = orbWrapperRef.current.getBoundingClientRect();
        orbStartPosRef.current = { x: rect.left, y: rect.top };
      }
      isDraggingRef.current = false;
      hasActivatedRef.current = false;
      // Start the long-press clock; drag cancels it, pointer-up fires the tap.
      pressStartRef.current = performance.now();
      tickLongPress(pressStartRef.current);
    },
    [enabled, tickLongPress],
  );
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pressStartRef.current) return;
      const dx = e.clientX - pointerDownPosRef.current.x;
      const dy = e.clientY - pointerDownPosRef.current.y;
      if (!isDraggingRef.current && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        isDraggingRef.current = true;
        resetPress();
      }
      if (isDraggingRef.current && orbWrapperRef.current) {
        const width = orbWrapperRef.current.offsetWidth || 68;
        const height = orbWrapperRef.current.offsetHeight || 68;
        const clampedX = Math.max(12, Math.min(window.innerWidth - width - 12, orbStartPosRef.current.x + dx));
        const clampedY = Math.max(12, Math.min(window.innerHeight - height - 12, orbStartPosRef.current.y + dy));
        setOrbPos({ x: clampedX, y: clampedY });
      }
    },
    [resetPress],
  );

  const handlePointerUp = useCallback(() => {
    if (pressStartRef.current && !isDraggingRef.current && !hasActivatedRef.current) {
      // Tap opens chat immediately; long-press (if reached) already triggered voice.
      onTap();
    }
    resetPress();
    isDraggingRef.current = false;
  }, [resetPress, onTap]);

  return {
    orbWrapperRef,
    orbPos,
    pressProgress,
    showHint,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}

/* ---------------------------------------------------------------------------
 * Main FloatingAgent component
 * ------------------------------------------------------------------------- */

const AMBIENT_RADIAL: Record<Mode, string> = {
  LISTENING:
    "radial-gradient(circle at 50% 45%, rgba(229, 169, 109, 0.16) 0%, rgba(7, 11, 20, 0) 64%)",
  THINKING:
    "radial-gradient(circle at 50% 45%, rgba(167, 139, 250, 0.19) 0%, rgba(7, 11, 20, 0) 64%)",
  SPEAKING:
    "radial-gradient(circle at 50% 45%, rgba(192, 108, 155, 0.19) 0%, rgba(7, 11, 20, 0) 64%)",
  IDLE:
    "radial-gradient(circle at 50% 45%, rgba(7, 11, 20, 0) 0%, rgba(7, 11, 20, 0) 64%)",
};

const PILL_STYLES: Record<Mode, string> = {
  LISTENING:
    "border-amber-400/70 bg-amber-500/15 text-amber-200 shadow-[0_0_22px_rgba(229,169,109,0.35)]",
  THINKING:
    "border-violet-400/75 bg-violet-500/15 text-violet-200 shadow-[0_0_24px_rgba(167,139,250,0.4)]",
  SPEAKING:
    "border-pink-400/75 bg-pink-500/15 text-pink-200 shadow-[0_0_24px_rgba(192,108,155,0.4)]",
  IDLE:
    "border-slate-500/50 bg-slate-500/10 text-slate-400 shadow-[0_0_18px_rgba(100,116,139,0.25)]",
};

export function FloatingAgent() {
  const lang = useBotStore((s) => s.lang);
  const conversationId = useBotStore((s) => s.conversationId);
  const setConversationId = useBotStore((s) => s.setConversationId);
  const reset = useBotStore((s) => s.reset);
  const requestVoiceMode = useBotStore((s) => s.requestVoiceMode);
  const clearVoiceMode = useBotStore((s) => s.clearVoiceMode);
  const streaming = useBotStore((s) => s.streaming);
  const messages = useBotStore((s) => s.messages);

  // Session management — shared active session ID synchronized with Voice Orb
    const [sessionId, setSessionId] = useState<string | undefined>(conversationId || undefined);
    const apiBaseUrl = (process.env.NEXT_PUBLIC_APP_BASE_URL as string) || (process.env.VITE_API_BASE_URL as string) || "";

    // Callback when session changes — notifies parent/consumer
    const onSessionChange = useCallback((newSessionId: string) => {
      setSessionId(newSessionId);
      setConversationId(newSessionId);
    }, [setConversationId]);

  const { isOpen, openAgent, closeAgent, pendingContext } = useFloatingAgent();
  const [mode, setMode] = useState<Mode>("IDLE");
  // Tap always opens CHAT (never the voice panel). Voice is reserved for a
  // 500ms long-press on the docked orb, so an accidental tap can never
  // auto-open the microphone view.
  const [view, setView] = useState<"voice" | "chat" | "inbox">("chat");

  // The Inbox tab is the mission/action-confirmation surface. Faculty confirm
  // AI-prepared missions; Principal / Vice Principal get the role-scoped
  // executive action inbox (same BFF the pages use, so the two never
  // diverge). Students have no missions to confirm — their agent surface is
  // the read-only chat. Role comes from the authenticated store, never a
  // client-side toggle.
  const authRole = useAuthStore((s) => s.role);
  const isInboxVisible =
    authRole === "faculty" || authRole === "principal" || authRole === "vice_principal";

  // Expose open/close globally so faculty page shortcuts can launch the agent
  // with pre-filled context. Keep these effects lifecycle-safe for SSR and
  // remove them on unmount instead of assigning during render.
  useEffect(() => {
    if (typeof window === "undefined") return;
    (window as any).__cejosOpenAgent = openAgent;
    (window as any).__cejosCloseAgent = closeAgent;
    return () => {
      delete (window as any).__cejosOpenAgent;
      delete (window as any).__cejosCloseAgent;
    };
  }, [openAgent, closeAgent]);

  // A page-provided shortcut must actually reach the chat. The previous
  // implementation stored pendingContext but never consumed it, and a one-shot
  // window event was lost whenever UcejChatView's lazy chunk had not mounted
  // yet. Queue it in the shared store instead; the chat view drains it on
  // mount, so ordering no longer depends on chunk load timing.
  useEffect(() => {
    if (!isOpen || !pendingContext?.initialMessage) return;
    setView("chat");
    useBotStore.getState().setPendingAgentMessage(
      pendingContext.initialMessage,
      pendingContext.tool ?? null,
    );
  }, [isOpen, pendingContext]);

  // STT — real mic transcript + listening flag
  const stt = useSpeechRecognition({
    lang,
    onFinal: (text) => {
      const trimmed = text.trim();
      if (trimmed) clearVoiceMode();
    },
  });

  // One-listening-session guard. The recognizer is started at most once per
  // overlay open; when an utterance ends we do NOT auto-restart (that previous
  // behaviour re-opened the mic in a loop, so it "never stopped listening").
  // The user re-taps the orb / mic to listen again.
  const listenStartedRef = useRef(false);

  // TTS — speaking flag (the existing bot drives actual TTS via BotPanel)
  const tts = useSpeechSynthesis(lang);
  const ttsStop = tts.stop;
  const ttsSpeaking = tts.speaking;
  const ttsSupported = tts.supported;

  // Live mic amplitude for LISTENING reactivity (stable function, no re-renders)
  const readMicLevel = useMicLevel(isOpen && stt.listening);

  // Map bot state → mode
  useEffect(() => {
    if (stt.listening) setMode("LISTENING");
    else if (ttsSpeaking) setMode("SPEAKING");
    else if (streaming) setMode("THINKING");
    else setMode("IDLE");
  }, [stt.listening, ttsSpeaking, streaming, isOpen]);

  // Auto-start listening ONCE when the overlay opens. The previous version
  // keyed on `!stt.listening`, so every time an utterance ended (listening →
  // false) the effect re-fired and re-opened the mic — an endless listen loop
  // that never stopped. Now we start at most one session per open; the
  // listenStartedRef guard is reset when the overlay closes so the next open
  // listens again. The user re-taps to listen more.
  useEffect(() => {
    if (!isOpen) {
      listenStartedRef.current = false;
      return;
    }
    // Mic auto-starts only when opened via the voice path (long-press or the
    // voice tab). A plain tap lands in the chat view and must NOT open the
    // microphone automatically.
    if (view === "voice" && stt.supported && !listenStartedRef.current && !stt.listening) {
      listenStartedRef.current = true;
      stt.start();
    }
  }, [isOpen, view, stt.supported, stt.listening, stt.start]);

  // Stop TTS if user starts speaking (stable deps — no loop)
  useEffect(() => {
    if (stt.listening && ttsSpeaking) ttsStop();
  }, [stt.listening, ttsSpeaking, ttsStop]);

  // Live captions
  const streamingMsg = useMemo<BotMsg | null>(
    () =>
      [...messages]
        .reverse()
        .find((m) => m.role === "assistant" && m.status === "streaming") ?? null,
    [messages],
  );
  const lastDoneMsg = useMemo<BotMsg | null>(
    () =>
      ttsSpeaking
        ? [...messages].reverse().find((m) => m.role === "assistant" && m.status === "done") ??
          null
        : null,
    [messages, ttsSpeaking],
  );

  const caption = useMemo(() => {
    if (mode === "LISTENING" && stt.interim) {
      return { kind: "listening" as const, text: stt.interim };
    }
    if (mode === "THINKING") {
      const text = streamingMsg?.content.slice(-120) ?? "";
      return { kind: "thinking" as const, text };
    }
    if (mode === "SPEAKING") {
      const text = lastDoneMsg?.content.slice(0, 160) ?? "";
      return { kind: "speaking" as const, text };
    }
    return { kind: "idle" as const, text: "" };
  }, [mode, stt.interim, streamingMsg, lastDoneMsg]);

  const audioLevel = mode === "LISTENING" ? readMicLevel : null;

  // Drag + long-press handlers
  const openChat = useCallback(() => {
    openAgent();
    setView("chat");
  }, [openAgent]);

  const openVoice = useCallback(() => {
    openAgent();
    requestVoiceMode();
    setView("voice");
  }, [openAgent, requestVoiceMode]);

  const dismiss = useCallback(() => {
    if (stt.listening) stt.stop();
    ttsStop();
    clearVoiceMode();
    setView("chat");
    closeAgent();
  }, [stt, ttsStop, clearVoiceMode, closeAgent]);

  const {
    orbWrapperRef,
    orbPos,
    pressProgress,
    showHint,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  } = useOrbDrag({ onTap: openChat, onLongPress: openVoice, enabled: !isOpen });

  // Escape key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, dismiss]);

  return (
    <>
      {/* Docked orb — drag + 500ms long-press */}
      {!isOpen && (
        <div
          ref={orbWrapperRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={
            orbPos
              ? { left: `${orbPos.x}px`, top: `${orbPos.y}px`, zIndex: 9999 }
              : { right: "28px", bottom: "32px", zIndex: 9999 }
          }
          className="fixed z-[9999] touch-none cursor-grab active:cursor-grabbing select-none"
          role="button"
          aria-label="Tap to open chat · Hold for voice · Drag to move"
        >
          <div className="relative w-[68px] h-[68px] rounded-full flex items-center justify-center group">
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-amber-500/30 via-indigo-500/30 to-pink-500/30 blur-md group-hover:blur-lg transition-all duration-300" />

            <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 68 68" aria-hidden>
              <defs>
                <linearGradient id="fa-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F59E0B" />
                  <stop offset="50%" stopColor="#818CF8" />
                  <stop offset="100%" stopColor="#EC4899" />
                </linearGradient>
              </defs>
              <circle cx="34" cy="34" r="30" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="2.5" />
              <circle
                cx="34"
                cy="34"
                r="30"
                fill="none"
                stroke="url(#fa-ring)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - pressProgress)}
              />
            </svg>

            <div
              style={{ transform: `scale(${1 + pressProgress * 0.14})` }}
              className="relative w-12 h-12 rounded-full bg-[#070B14]/95 border border-white/15 shadow-2xl overflow-hidden flex items-center justify-center transition-transform duration-75"
            >
              <MiniOrbPreview />
            </div>
          </div>
        </div>
      )}

      {/* Expanded glassmorphism overlay */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) dismiss();
        }}
        className={`fixed inset-0 z-[9999] flex flex-col justify-between bg-[#070B14]/90 backdrop-blur-2xl transition-all duration-500 ${
          isOpen ? "opacity-100 pointer-events-auto scale-100" : "opacity-0 pointer-events-none scale-95"
        }`}
        role="dialog"
        aria-modal={isOpen}
        aria-label="Voice assistant"
      >
        <div
          className="absolute inset-0 pointer-events-none transition-all duration-700"
          style={{ background: AMBIENT_RADIAL[mode] }}
        />

        <div className="relative z-10 w-full max-w-xl mx-auto pt-6 sm:pt-9 px-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-6">
            <span className="text-[11px] font-mono tracking-[0.22em] text-slate-400 uppercase">
              UCEJ · {view === "voice" ? "VOICE" : "CHAT"}
            </span>

            <div className="flex items-center gap-2">
              {/* Voice / Chat view toggle */}
              <div className="flex items-center rounded-full bg-[#0F172A]/90 border border-white/10 p-0.5">
                <button
                  onClick={() => setView("voice")}
                  aria-label="Voice visualizer view"
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
                    view === "voice"
                      ? "bg-violet-500/25 text-violet-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Sparkles className="w-3 h-3" /> Voice
                </button>
                <button
                  onClick={() => setView("chat")}
                  aria-label="Chat view"
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
                    view === "chat"
                      ? "bg-cyan-500/25 text-cyan-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <MessageSquare className="w-3 h-3" /> Chat
                </button>
                {isInboxVisible && (
                  <button
                    onClick={() => setView("inbox")}
                    aria-label="Action inbox"
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
                      view === "inbox"
                        ? "bg-amber-500/25 text-amber-200"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Bell className="w-3 h-3" /> Inbox
                  </button>
                )}
              </div>

              <button
                onClick={dismiss}
                title="Minimize to Floating Orb (Esc)"
                className="w-8 h-8 rounded-full bg-[#0F172A]/90 hover:bg-slate-800 border border-white/10 flex items-center justify-center text-slate-300 transition active:scale-90"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {view === "voice" && (
            <div className="inline-flex items-center gap-2 sm:gap-3 p-1.5 rounded-full bg-[#0F172A]/80 border border-white/[0.08] backdrop-blur-xl shadow-xl">
              {(["LISTENING", "THINKING", "SPEAKING", "IDLE"] as const).map((pillMode) => {
              const active = mode === pillMode;
              const activeStyle = active ? PILL_STYLES[pillMode] : "border-transparent text-slate-400 hover:text-slate-200";
              return (
                <span
                  key={pillMode}
                  className={`px-4 sm:px-5 py-1.5 rounded-full border text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase transition-all duration-300 ${activeStyle}`}
                >
                  {pillMode}
                </span>
              );
            })}
            </div>
          )}
        </div>

        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
          className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-2xl mx-auto px-4 overflow-hidden"
        >
          {view === "chat" ? (
            /* Real chat panel (messages + composer + voice) — the bot's logic
               engine, now presented inside the glassmorphism overlay. */
            <div className="w-full max-w-xl mx-auto rounded-2xl bg-[#0B1120]/85 border border-white/10 shadow-2xl overflow-hidden max-h-full">
              <UcejChatView
                sessionId={sessionId}
                onSessionChange={onSessionChange}
                onSwitchToVoice={() => setView("voice")}
                apiBaseUrl={apiBaseUrl}
              />
            </div>
          ) : view === "voice" ? (
            <div className="w-full max-w-xl mx-auto rounded-2xl bg-[#0B1120]/85 border border-white/10 shadow-2xl overflow-hidden max-h-full">
              {/* The voice view is the SAME real chat engine — STT mic,
                  captions and TTS all live in its composer. Only the visual
                  presentation differs here; nothing is stubbed. */}
              <UcejChatView
                sessionId={sessionId}
                onSessionChange={onSessionChange}
                onSwitchToVoice={() => setView("voice")}
                apiBaseUrl={apiBaseUrl}
              />
            </div>
          ) : view === "inbox" && isInboxVisible ? (
            <div className="w-full max-w-xl mx-auto rounded-2xl bg-[#0B1120]/85 border border-white/10 shadow-2xl overflow-hidden max-h-full">
              {authRole === "principal" || authRole === "vice_principal" ? (
                <ExecutiveSmartInbox
                  className="p-4"
                  onActionSelect={() => {
                    // Task detail + "Ask agent" stay inside the agent; the
                    // role's dashboards remain the detailed decision surface.
                  }}
                />
              ) : (
                <FacultySmartInbox
                  className="p-4"
                  onActionSelect={() => {
                    // Mission details and confirmation are handled inline in the
                    // inbox; keep the user there instead of switching to chat.
                  }}
                />
              )}
            </div>
          ) : (
            <>
              <div
                className="relative w-full max-w-[400px] aspect-square flex items-center justify-center cursor-pointer"
                onClick={() => setView("chat")}
                role="button"
                tabIndex={0}
                aria-label="Open chat"
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setView("chat");
                  }
                }}
              >
                <JarvisParticleCanvas mode={mode} audioLevel={audioLevel} />
              </div>

          <div className="min-h-[72px] max-w-lg mx-auto text-center px-4 -mt-3 flex flex-col items-center justify-center">
            {caption.kind === "listening" && caption.text && (
              <p className="text-lg sm:text-xl font-medium tracking-tight text-[#E5A96D] transition-all">
                “{caption.text}”
              </p>
            )}
            {caption.kind === "thinking" && caption.text && (
              <p className="text-lg sm:text-xl font-medium tracking-tight text-[#A78BFA] animate-pulse">
                {caption.text}
              </p>
            )}
            {caption.kind === "speaking" && caption.text && (
              <p className="text-lg sm:text-xl font-medium tracking-tight leading-relaxed text-pink-100">
                {caption.text}
              </p>
            )}
            {caption.kind === "idle" && (
              <p className="text-xs text-slate-400">
                {stt.listening
                  ? "Listening…"
                  : ttsSpeaking
                    ? "Speaking…"
                    : streaming
                      ? "Thinking…"
                      : "Ask a question or type in the chat panel."}
              </p>
            )}

            <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-slate-400">
              {mode === "LISTENING" && "Acoustic Field · Listening for Voice"}
              {mode === "THINKING" && "Neural Synthesis · Processing Context"}
              {mode === "SPEAKING" && "Vocal Harmonic Resonance"}
              {mode === "IDLE" && "Standing By · Tap to Start"}
            </span>
            </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default FloatingAgent;
