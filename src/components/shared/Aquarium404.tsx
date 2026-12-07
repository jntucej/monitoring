// src/components/shared/Aquarium404.tsx
// Gate Monitor 404 Interactive Aquarium ("This page sank")
// Fully typed JavaScript / TypeScript wrapper around the interactive aquarium component.

"use client";

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Waves,
  Sparkles,
  RotateCcw,
  Fish,
  Compass,
  Volume2,
  VolumeX,
  ArrowRight,
  SlidersHorizontal,
  X,
  Home,
} from 'lucide-react';

interface AquaticAudioEngineInstance {
  ctx: AudioContext | null;
  enabled: boolean;
  ambienceGain: GainNode | null;
  init: () => void;
  startAmbience: () => void;
  toggle: () => boolean;
  playSplash: (intensity?: number) => void;
  playTossChime: () => void;
  playBubble: (freq?: number, volume?: number) => void;
}

class AquaticAudioEngine implements AquaticAudioEngineInstance {
  ctx: AudioContext | null = null;
  enabled: boolean = false;
  ambienceGain: GainNode | null = null;

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.startAmbience();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  startAmbience() {
    if (!this.ctx || this.ambienceGain) return;
    try {
      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 0.6;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;

      const gain = this.ctx.createGain();
      gain.gain.value = this.enabled ? 0.045 : 0;
      this.ambienceGain = gain;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start();
    } catch {
      // Ignore audio interruption errors
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.init();
      if (this.ambienceGain && this.ctx) {
        this.ambienceGain.gain.setTargetAtTime(0.045, this.ctx.currentTime, 0.15);
      }
      this.playBubble(620, 0.08);
    } else if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    }
    return this.enabled;
  }

  playSplash(intensity = 0.5) {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const duration = Math.min(0.45, 0.16 + intensity * 0.25);
      const bufferSize = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < bufferSize; i++) {
        const env = Math.pow(1 - i / bufferSize, 1.8);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520 + intensity * 380, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + duration);
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.min(0.18, 0.03 + intensity * 0.12), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);
      noise.stop(now + duration);
    } catch {
      // Ignore audio interruption errors
    }
  }

  playTossChime() {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // Ignore audio interruption errors
    }
  }

  playBubble(freq = 450, volume = 0.05) {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.85, now + 0.12);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } catch {
      // Ignore audio interruption errors
    }
  }
}

function createDigitSprite(char: string, width: number, height: number): HTMLCanvasElement {
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const pad = 44;
  const cw = (width + pad * 2) * dpr;
  const ch = (height + pad * 2) * dpr;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);

  const cx = width / 2 + pad;
  const cy = height / 2 + pad;
  const fontSize = Math.floor(height * 0.96);
  const fontSpec = `900 ${fontSize}px "Inter", "SF Pro Display", system-ui, -apple-system, sans-serif`;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec;

  ctx.save();
  ctx.shadowColor = 'rgba(2, 12, 27, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#0F172A';
  ctx.fillText(char, cx, cy);
  ctx.restore();

  const depthSteps = 12;
  for (let i = depthSteps; i >= 1; i--) {
    const ratio = i / depthSteps;
    const shade = Math.round(135 + (1 - ratio) * 75);
    const blueTint = Math.round(160 + (1 - ratio) * 75);
    ctx.fillStyle = `rgb(${shade}, ${Math.min(255, shade + 14)}, ${Math.min(255, blueTint + 20)})`;
    ctx.fillText(char, cx + i * 0.65, cy + i * 0.85);
  }

  const faceGrad = ctx.createLinearGradient(cx, cy - height * 0.45, cx, cy + height * 0.45);
  faceGrad.addColorStop(0, '#FFFFFF');
  faceGrad.addColorStop(0.45, '#F1F5F9');
  faceGrad.addColorStop(0.85, '#CBD5E1');
  faceGrad.addColorStop(1, '#94A3B8');

  ctx.fillStyle = faceGrad;
  ctx.fillText(char, cx, cy);

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const specGrad = ctx.createLinearGradient(
    cx - width * 0.4,
    cy - height * 0.45,
    cx + width * 0.35,
    cy + height * 0.45
  );
  specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  specGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.15)');
  specGrad.addColorStop(0.75, 'rgba(14, 116, 144, 0.08)');
  specGrad.addColorStop(1, 'rgba(15, 23, 42, 0.25)');
  ctx.fillStyle = specGrad;
  ctx.fillRect(0, 0, width + pad * 2, height + pad * 2);
  ctx.restore();

  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.strokeText(char, cx, cy);

  return canvas;
}

function sampleDigitMask(char: string, width: number, height: number): Array<{ lx: number; ly: number }> {
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = width;
  sampleCanvas.height = height;
  const sctx = sampleCanvas.getContext('2d');
  if (!sctx) return [];
  const fontSize = Math.floor(height * 0.96);
  sctx.font = `900 ${fontSize}px "Inter", "SF Pro Display", system-ui, -apple-system, sans-serif`;
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillStyle = '#FFF';
  sctx.fillText(char, width / 2, height / 2);

  const imgData = sctx.getImageData(0, 0, width, height).data;
  const points: Array<{ lx: number; ly: number }> = [];
  const stepX = Math.max(8, Math.floor(width / 11));
  const stepY = Math.max(8, Math.floor(height / 13));

  for (let y = stepY / 2; y < height; y += stepY) {
    for (let x = stepX / 2; x < width; x += stepX) {
      const px = Math.floor(x);
      const py = Math.floor(y);
      const alpha = imgData[(py * width + px) * 4 + 3];
      if (alpha > 128) {
        points.push({
          lx: px - width / 2,
          ly: py - height / 2,
        });
      }
    }
  }
  return points;
}

interface Aquarium404Props {
  defaultBrand?: string;
  defaultHeadline?: string;
  defaultSubtitle?: string;
  homeHref?: string;
  onNavigateHome?: () => void;
}

export default function Aquarium404({
  defaultBrand = 'Gate Monitor',
  defaultHeadline = 'This page sank',
  defaultSubtitle = 'Give the water a stir, feed the fish, or grab a digit and toss it back in.',
  homeHref = '/',
  onNavigateHome,
}: Aquarium404Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<AquaticAudioEngineInstance>(new AquaticAudioEngine());

  const [soundOn, setSoundOn] = useState(false);
  const [, setIsShaking] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [brandName] = useState(defaultBrand);
  const [headline] = useState(defaultHeadline);
  const [subtitle] = useState(defaultSubtitle);
  const [ctaLabel] = useState('Back to Safety');

  const simRef = useRef<any>({
    width: 1200,
    height: 800,
    waterLevelRatio: 0.56,
    springs: [],
    digits: [],
    fish: [],
    crab: null,
    kelp: [],
    bubbles: [],
    splashes: [],
    food: [],
    pebbles: [],
    rocks: [],
    pointer: {
      x: -1000,
      y: -1000,
      px: -1000,
      py: -1000,
      vx: 0,
      vy: 0,
      isDown: false,
      grabbedDigit: null,
      grabOffsetX: 0,
      grabOffsetY: 0,
      downTime: 0,
      movedDist: 0,
    },
    time: 0,
    initialized: false,
  });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const handleReturnHome = useCallback(
    (e?: React.MouseEvent) => {
      if (onNavigateHome) {
        e?.preventDefault();
        onNavigateHome();
        return;
      }
      if (e && homeHref === '/') {
        e.preventDefault();
        showToast(`Navigating to ${homeHref} — Surface restored`);
        window.location.href = homeHref;
      }
    },
    [onNavigateHome, homeHref, showToast]
  );

  const getWaterHeightAt = useCallback((x: number) => {
    const sim = simRef.current;
    const springs = sim.springs;
    if (!springs.length) return sim.height * sim.waterLevelRatio;
    const clampedX = Math.max(0, Math.min(sim.width, x));
    const idxFloat = (clampedX / sim.width) * (springs.length - 1);
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(springs.length - 1, i0 + 1);
    const t = idxFloat - i0;
    return springs[i0].y * (1 - t) + springs[i1].y * t;
  }, []);

  const triggerSplash = useCallback((x: number, velocityY: number, radius = 45, emitParticles = true) => {
    const sim = simRef.current;
    const springs = sim.springs;
    if (!springs.length) return;

    const clampedVy = Math.max(-720, Math.min(720, velocityY));
    for (let i = 0; i < springs.length; i++) {
      const dist = Math.abs(springs[i].x - x);
      if (dist < radius) {
        const falloff = Math.cos((dist / radius) * (Math.PI / 2));
        springs[i].vy += clampedVy * falloff * 0.82;
      }
    }

    const intensity = Math.min(1, Math.abs(clampedVy) / 520);
    if (emitParticles && intensity > 0.16) {
      const waterY = getWaterHeightAt(x);
      const dropCount = Math.floor(4 + intensity * 14);
      for (let i = 0; i < dropCount; i++) {
        sim.splashes.push({
          x: x + (Math.random() - 0.5) * radius * 0.9,
          y: waterY - 2,
          vx: (Math.random() - 0.5) * (130 + intensity * 170),
          vy: -(90 + Math.random() * (170 + intensity * 210)),
          r: 1.8 + Math.random() * 2.8,
          life: 1.0,
        });
      }

      const bubbleCount = Math.floor(3 + intensity * 9);
      for (let i = 0; i < bubbleCount; i++) {
        sim.bubbles.push({
          x: x + (Math.random() - 0.5) * radius * 0.85,
          y: waterY + 6 + Math.random() * 28,
          r: 1.8 + Math.random() * 4.2,
          vy: -(32 + Math.random() * 58),
          wobblePhase: Math.random() * Math.PI * 2,
          alpha: 0.45 + Math.random() * 0.4,
        });
      }

      audioRef.current.playSplash(intensity);
    }
  }, [getWaterHeightAt]);

  const initSimulation = useCallback((w: number, h: number) => {
    const sim = simRef.current;
    sim.width = w;
    sim.height = h;
    const baseWaterY = h * sim.waterLevelRatio;
    const seabedY = h - Math.max(42, h * 0.068);

    const numSprings = Math.max(185, Math.floor(w / 6));
    sim.springs = Array.from({ length: numSprings }, (_, i) => ({
      x: (i / (numSprings - 1)) * w,
      y: baseWaterY,
      targetY: baseWaterY,
      vy: 0,
    }));

    const digitScale = Math.max(0.58, Math.min(1.18, Math.min(w / 1020, h / 740)));
    const dWidth = Math.round(138 * digitScale);
    const dHeight = Math.round(168 * digitScale);
    const spread = Math.min(w * 0.25, 225 * digitScale);

    const sprite4 = createDigitSprite('4', dWidth, dHeight);
    const sprite0 = createDigitSprite('0', dWidth, dHeight);
    const pts4 = sampleDigitMask('4', dWidth, dHeight);
    const pts0 = sampleDigitMask('0', dWidth, dHeight);

    sim.digits = [
      {
        id: 'left-4',
        char: '4',
        x: w * 0.5 - spread,
        y: baseWaterY + 10 * digitScale,
        vx: 0,
        vy: 0,
        angle: -0.09,
        vAngle: 0,
        width: dWidth,
        height: dHeight,
        radius: dWidth * 0.46,
        density: 0.58,
        sprite: sprite4,
        samplePoints: pts4,
        wasSubmergedRatio: 0.55,
        wetness: 0.75,
      },
      {
        id: 'center-0',
        char: '0',
        x: w * 0.5,
        y: baseWaterY + 62 * digitScale,
        vx: 0,
        vy: 0,
        angle: -0.14,
        vAngle: 0,
        width: dWidth,
        height: dHeight,
        radius: dWidth * 0.46,
        density: 0.86,
        sprite: sprite0,
        samplePoints: pts0,
        wasSubmergedRatio: 0.9,
        wetness: 1.0,
      },
      {
        id: 'right-4',
        char: '4',
        x: w * 0.5 + spread,
        y: baseWaterY + 28 * digitScale,
        vx: 0,
        vy: 0,
        angle: 0.05,
        vAngle: 0,
        width: dWidth,
        height: dHeight,
        radius: dWidth * 0.46,
        density: 0.64,
        sprite: sprite4,
        samplePoints: pts4,
        wasSubmergedRatio: 0.7,
        wetness: 0.85,
      },
    ];

    const speciesList = [
      {
        name: 'Neon Tetra',
        type: 'tetra',
        bodyTop: '#0284C7',
        bodyMid: '#22D3EE',
        bodyBelly: '#E0F2FE',
        finColor: 'rgba(56, 189, 248, 0.78)',
        stripeColor: '#38BDF8',
        tailAccent: '#F43F5E',
        size: 0.96,
      },
      {
        name: 'Copper Angelfish',
        type: 'angelfish',
        bodyTop: '#C2410C',
        bodyMid: '#FB923C',
        bodyBelly: '#FEF08A',
        finColor: 'rgba(251, 146, 60, 0.82)',
        stripeColor: '#431407',
        tailAccent: '#FDE047',
        size: 1.05,
      },
      {
        name: 'Bioluminescent Koi',
        type: 'koi',
        bodyTop: '#F8FAFC',
        bodyMid: '#E2E8F0',
        bodyBelly: '#BAE6FD',
        finColor: 'rgba(186, 230, 253, 0.74)',
        stripeColor: '#EA580C',
        tailAccent: '#38BDF8',
        size: 1.15,
      },
    ];

    const fishCount = w < 640 ? 9 : 12;
    sim.fish = Array.from({ length: fishCount }, (_, i) => {
      const species = speciesList[i % speciesList.length];
      const dir = Math.random() > 0.5 ? 1 : -1;
      const scale = species.size * (0.82 + Math.random() * 0.34) * Math.max(0.75, digitScale);
      return {
        x: Math.random() * (w - 120) + 60,
        y: baseWaterY + 45 + Math.random() * Math.max(80, seabedY - baseWaterY - 90),
        vx: dir * (48 + Math.random() * 52),
        vy: (Math.random() - 0.5) * 18,
        speedBase: 56 + Math.random() * 44,
        tailPhase: Math.random() * Math.PI * 2,
        scale,
        species,
        layer: i % 3 === 0 ? 'front' : 'back',
        panicTimer: 0,
        targetFood: null,
      };
    });

    sim.crab = {
      x: Math.max(95, w * 0.23),
      y: seabedY - 12,
      vx: 26,
      dir: 1,
      legPhase: 0,
      clawSnap: 0,
      eyeLookX: 0,
      eyeLookY: 0,
      scale: Math.max(0.78, Math.min(1.08, digitScale)),
      pauseTimer: 0,
    };

    sim.rocks = [
      { x: 64, y: seabedY + 2, rx: 38, ry: 16, shade: '#1E293B' },
      { x: 112, y: seabedY + 4, rx: 28, ry: 12, shade: '#334155' },
      { x: w - 72, y: seabedY + 2, rx: 42, ry: 17, shade: '#1E293B' },
      { x: w - 124, y: seabedY + 4, rx: 26, ry: 12, shade: '#334155' },
    ];

    const kelpAnchors = [
      w * 0.04,
      w * 0.075,
      w * 0.11,
      w * 0.145,
      w * 0.855,
      w * 0.89,
      w * 0.925,
      w * 0.96,
    ];
    sim.kelp = kelpAnchors.map((baseX, idx) => {
      const segCount = 9 + (idx % 4);
      const maxKelpH = Math.max(110, (seabedY - baseWaterY) * (0.58 + (idx % 3) * 0.14));
      const segLen = maxKelpH / segCount;
      const nodes = Array.from({ length: segCount + 1 }, (_, nIdx) => ({
        x: baseX,
        y: seabedY + 4 - nIdx * segLen,
      }));
      return {
        baseX,
        baseY: seabedY + 4,
        segLen,
        nodes,
        width: 9 + (idx % 3) * 3.5,
        phase: idx * 0.85,
        layer: idx % 2 === 0 ? 'front' : 'back',
        colorTop: idx % 2 === 0 ? '#10B981' : '#14B8A6',
        colorBottom: '#064E3B',
      };
    });

    const pebbleCount = Math.min(48, Math.max(22, Math.floor(w / 28)));
    sim.pebbles = Array.from({ length: pebbleCount }, () => ({
      x: Math.random() * w,
      y: seabedY + 6 + Math.random() * Math.max(18, h - seabedY - 12),
      rx: 3 + Math.random() * 7,
      ry: 2 + Math.random() * 3.5,
      rot: (Math.random() - 0.5) * 0.5,
      color: ['#927E5E', '#78664A', '#A89472', '#5C4D37'][Math.floor(Math.random() * 4)],
    }));

    sim.bubbles = Array.from({ length: 18 }, () => ({
      x: Math.random() * w,
      y: baseWaterY + 30 + Math.random() * Math.max(80, seabedY - baseWaterY - 40),
      r: 1.5 + Math.random() * 3.5,
      vy: -(24 + Math.random() * 38),
      wobblePhase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.4,
    }));

    sim.splashes = [];
    sim.food = [];
    sim.initialized = true;
  }, []);

  const handleShakeWindow = useCallback(() => {
    const sim = simRef.current;
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 540);

    const points = [0.18, 0.42, 0.68, 0.85];
    points.forEach((ratio, idx) => {
      triggerSplash(sim.width * ratio, (idx % 2 === 0 ? 1 : -1) * 420, 95, true);
    });

    sim.digits.forEach((d: any) => {
      d.vx += (Math.random() - 0.5) * 260;
      d.vy -= 140 + Math.random() * 110;
      d.vAngle += (Math.random() - 0.5) * 2.8;
    });
    sim.fish.forEach((f: any) => {
      f.panicTimer = 1.2;
      f.vx += (Math.random() - 0.5) * 220;
    });

    showToast('Aquarium stirred!');
  }, [triggerSplash, showToast]);

  const handleDropFood = useCallback(
    (clickX?: number, clickY?: number) => {
      const sim = simRef.current;
      const baseWaterY = sim.height * sim.waterLevelRatio;
      const startX =
        typeof clickX === 'number' ? clickX : sim.width * (0.25 + Math.random() * 0.5);
      const startY = typeof clickY === 'number' ? Math.max(baseWaterY + 8, clickY) : baseWaterY + 12;

      const count = 6;
      for (let i = 0; i < count; i++) {
        sim.food.push({
          x: startX + (Math.random() - 0.5) * 60,
          y: startY + (Math.random() - 0.5) * 16,
          vx: (Math.random() - 0.5) * 22,
          vy: 14 + Math.random() * 14,
          r: 2.8 + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
        });
      }

      triggerSplash(startX, 95, 34, false);
      audioRef.current.playBubble(520, 0.05);
      if (typeof clickX !== 'number') {
        showToast('Dropped fish food flakes');
      }
    },
    [triggerSplash, showToast]
  );

  const handleResetDigits = useCallback(() => {
    const sim = simRef.current;
    const baseWaterY = sim.height * sim.waterLevelRatio;
    const digitScale = Math.max(0.58, Math.min(1.18, Math.min(sim.width / 1020, sim.height / 740)));
    const spread = Math.min(sim.width * 0.25, 225 * digitScale);
    const targets = [
      { x: sim.width * 0.5 - spread, y: baseWaterY - 65, angle: -0.08 },
      { x: sim.width * 0.5, y: baseWaterY - 40, angle: -0.12 },
      { x: sim.width * 0.5 + spread, y: baseWaterY - 55, angle: 0.06 },
    ];
    sim.digits.forEach((d: any, idx: number) => {
      const t = targets[idx] || targets[0];
      d.x = t.x;
      d.y = t.y;
      d.vx = 0;
      d.vy = 140;
      d.angle = t.angle;
      d.vAngle = 0;
    });
    showToast('404 digits reset');
  }, [showToast]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleResize = () => {
      const rect = containerRef.current
        ? containerRef.current.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };
      const fallbackH = Math.max(
        640,
        rect.height > 100 ? rect.height : window.innerHeight * 0.92
      );
      const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
      const h = Math.max(400, Math.floor(fallbackH));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sim = simRef.current;
      if (!sim.initialized) {
        initSimulation(w, h);
      } else {
        const oldW = sim.width || w;
        const oldH = sim.height || h;
        sim.width = w;
        sim.height = h;
        const newWaterY = h * sim.waterLevelRatio;
        const newSeabedY = h - Math.max(42, h * 0.068);

        const numSprings = Math.max(185, Math.floor(w / 6));
        sim.springs = Array.from({ length: numSprings }, (_, i) => ({
          x: (i / (numSprings - 1)) * w,
          y: newWaterY,
          targetY: newWaterY,
          vy: 0,
        }));

        sim.digits.forEach((d: any) => {
          d.x = (d.x / oldW) * w;
          d.y = (d.y / oldH) * h;
        });

        sim.rocks = [
          { x: 64, y: newSeabedY + 2, rx: 38, ry: 16, shade: '#1E293B' },
          { x: 112, y: newSeabedY + 4, rx: 28, ry: 12, shade: '#334155' },
          { x: w - 72, y: newSeabedY + 2, rx: 42, ry: 17, shade: '#1E293B' },
          { x: w - 124, y: newSeabedY + 4, rx: 26, ry: 12, shade: '#334155' },
        ];

        sim.kelp.forEach((k: any) => {
          k.baseX = (k.baseX / oldW) * w;
          k.baseY = newSeabedY + 4;
          k.nodes.forEach((node: any, idx: number) => {
            node.x = k.baseX;
            node.y = newSeabedY - idx * k.segLen;
          });
        });

        if (sim.crab) {
          sim.crab.x = Math.min(w - 70, Math.max(70, (sim.crab.x / oldW) * w));
          sim.crab.y = newSeabedY - 12;
        }
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    // Re-measure if the container's rendered height changes (e.g. viewport
    // orientation change, parent layout shift) so the canvas never stays at
    // a stale / zero height.
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(containerRef.current);
    }

    let animFrameId: number;
    let lastTimestamp = performance.now();

    const stepAndRender = (now: number) => {
      const rawDt = (now - lastTimestamp) / 1000;
      lastTimestamp = now;
      const dt = Math.min(0.032, Math.max(0.008, rawDt));
      const sim = simRef.current;
      const { width: w, height: h, pointer } = sim;
      sim.time += dt;

      const baseWaterY = h * sim.waterLevelRatio;
      const seabedY = h - Math.max(42, h * 0.068);

      const springs = sim.springs;
      const tension = 135;
      const damping = 3.2;
      const spreadFactor = 0.24;

      for (let i = 0; i < springs.length; i++) {
        const s = springs[i];
        const swell =
          Math.sin(sim.time * 1.45 + i * 0.055) * 3.2 +
          Math.cos(sim.time * 2.3 - i * 0.09) * 1.6;
        const target = baseWaterY + swell;
        const disp = target - s.y;
        const accel = tension * disp - damping * s.vy;
        s.vy += accel * dt;
        s.y += s.vy * dt;
      }

      const leftDeltas = new Float32Array(springs.length);
      const rightDeltas = new Float32Array(springs.length);
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < springs.length; i++) {
          if (i > 0) {
            leftDeltas[i] = spreadFactor * (springs[i].y - springs[i - 1].y);
            springs[i - 1].vy += leftDeltas[i] * 14;
          }
          if (i < springs.length - 1) {
            rightDeltas[i] = spreadFactor * (springs[i].y - springs[i + 1].y);
            springs[i + 1].vy += rightDeltas[i] * 14;
          }
        }
        for (let i = 0; i < springs.length; i++) {
          if (i > 0) springs[i - 1].y += leftDeltas[i] * 0.5;
          if (i < springs.length - 1) springs[i + 1].y += rightDeltas[i] * 0.5;
        }
      }

      const gravity = 820;

      for (let i = 0; i < sim.digits.length; i++) {
        const d = sim.digits[i];

        if (pointer.grabbedDigit === d) {
          const targetX = pointer.x + pointer.grabOffsetX;
          const targetY = pointer.y + pointer.grabOffsetY;
          const prevX = d.x;
          const prevY = d.y;
          d.x += (targetX - d.x) * Math.min(1, dt * 18);
          d.y += (targetY - d.y) * Math.min(1, dt * 18);
          d.vx = (d.x - prevX) / dt;
          d.vy = (d.y - prevY) / dt;
          d.vAngle += (d.vx * 0.0022 - d.angle * 3.5 - d.vAngle * 6) * dt;
          d.angle += d.vAngle * dt;

          const waterY = getWaterHeightAt(d.x);
          const isSubmerged = d.y + d.height * 0.45 > waterY;
          if (isSubmerged) {
            d.wetness = 1.0;
          } else if (d.wetness > 0) {
            d.wetness = Math.max(0, d.wetness - dt * 0.45);
            if (Math.random() < d.wetness * 0.45) {
              sim.splashes.push({
                x: d.x + (Math.random() - 0.5) * d.width * 0.65,
                y: d.y + d.height * 0.32,
                vx: d.vx * 0.15 + (Math.random() - 0.5) * 18,
                vy: 30 + Math.random() * 40,
                r: 1.8 + Math.random() * 2.2,
                life: 0.9,
              });
            }
          }

          if (Math.abs(d.y - waterY) < d.height * 0.55) {
            const speed = Math.hypot(d.vx, d.vy);
            if (speed > 80) {
              triggerSplash(
                d.x,
                d.vy * 0.35 + Math.abs(d.vx) * 0.15,
                d.width * 0.45,
                speed > 280
              );
            }
          }
        } else {
          const cosA = Math.cos(d.angle);
          const sinA = Math.sin(d.angle);
          const pts = d.samplePoints;

          let submergedCount = 0;
          let buoyForceY = 0;
          let torque = 0;
          let avgWaterSlope = 0;

          for (let p = 0; p < pts.length; p++) {
            const pt = pts[p];
            const wx = d.x + pt.lx * cosA - pt.ly * sinA;
            const wy = d.y + pt.lx * sinA + pt.ly * cosA;
            const waterY = getWaterHeightAt(wx);

            if (wy > waterY) {
              submergedCount++;
              const depthFactor = Math.min(1.4, (wy - waterY) / 36 + 0.35);
              const pointBuoy = (gravity / d.density) * (1 / pts.length) * Math.min(1.15, depthFactor);
              buoyForceY -= pointBuoy;

              const leverX = wx - d.x;
              torque += leverX * (-pointBuoy) * 0.00018;

              const leftY = getWaterHeightAt(wx - 8);
              const rightY = getWaterHeightAt(wx + 8);
              avgWaterSlope += (rightY - leftY) / 16;
            }
          }

          const submergedRatio = pts.length > 0 ? submergedCount / pts.length : 0;
          if (submergedRatio > 0.1) {
            d.wetness = Math.min(1, d.wetness + dt * 2);
          } else if (d.wetness > 0) {
            d.wetness = Math.max(0, d.wetness - dt * 0.4);
          }

          if (sim.time > 0.4) {
            const deltaSub = submergedRatio - d.wasSubmergedRatio;
            if (deltaSub > 0.08 && d.vy > 65) {
              triggerSplash(d.x, Math.min(580, d.vy * 0.72), d.width * 0.62, d.vy > 110);
            } else if (deltaSub < -0.1 && d.vy < -110) {
              triggerSplash(d.x, d.vy * 0.35, d.width * 0.48, true);
            }
          }
          d.wasSubmergedRatio = submergedRatio;

          if (submergedCount > 0) {
            const slopeForce = (avgWaterSlope / submergedCount) * 180;
            d.vx += slopeForce * dt;
          }

          const rightingTorque = -Math.sin(d.angle) * (1.8 + submergedRatio * 4.2);

          d.vy += (gravity + buoyForceY) * dt;
          d.vAngle += (torque + rightingTorque) * dt;

          const linDrag = 0.992 - submergedRatio * 0.048;
          const angDrag = 0.985 - submergedRatio * 0.065;
          d.vx *= Math.pow(linDrag, dt * 60);
          d.vy *= Math.pow(linDrag, dt * 60);
          d.vAngle *= Math.pow(angDrag, dt * 60);

          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.angle += d.vAngle * dt;

          if (d.angle > 1.2) {
            d.angle = 1.2;
            d.vAngle *= -0.4;
          } else if (d.angle < -1.2) {
            d.angle = -1.2;
            d.vAngle *= -0.4;
          }

          const padX = d.width * 0.52;
          if (d.x < padX) {
            d.x = padX;
            d.vx = Math.abs(d.vx) * 0.55;
          } else if (d.x > w - padX) {
            d.x = w - padX;
            d.vx = -Math.abs(d.vx) * 0.55;
          }

          const maxBottom = seabedY - d.height * 0.36;
          if (d.y > maxBottom) {
            d.y = maxBottom;
            d.vy = -Math.abs(d.vy) * 0.3;
            d.vx *= 0.88;
          }
          if (d.y < 60) {
            d.y = 60;
            d.vy = Math.abs(d.vy) * 0.4;
          }
        }
      }

      for (let i = 0; i < sim.digits.length; i++) {
        for (let j = i + 1; j < sim.digits.length; j++) {
          const a = sim.digits[i];
          const b = sim.digits[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const minDist = (a.radius + b.radius) * 0.92;
          if (dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            if (pointer.grabbedDigit !== a) {
              a.x -= nx * overlap * 0.5;
              a.y -= ny * overlap * 0.5;
            }
            if (pointer.grabbedDigit !== b) {
              b.x += nx * overlap * 0.5;
              b.y += ny * overlap * 0.5;
            }
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const jImpulse = -1.45 * velAlongNormal * 0.5;
              if (pointer.grabbedDigit !== a) {
                a.vx -= jImpulse * nx;
                a.vy -= jImpulse * ny;
                a.vAngle -= jImpulse * 0.003;
              }
              if (pointer.grabbedDigit !== b) {
                b.vx += jImpulse * nx;
                b.vy += jImpulse * ny;
                b.vAngle += jImpulse * 0.003;
              }
            }
          }
        }
      }

      for (let kIdx = 0; kIdx < sim.kelp.length; kIdx++) {
        const k = sim.kelp[kIdx];
        k.nodes[0].x = k.baseX;
        k.nodes[0].y = k.baseY;

        for (let n = 1; n < k.nodes.length; n++) {
          const node = k.nodes[n];
          const prev = k.nodes[n - 1];
          const ratio = n / (k.nodes.length - 1);

          const currentForce =
            Math.sin(sim.time * 1.6 + k.phase + n * 0.42) * (10 + ratio * 18);

          const dxP = node.x - pointer.x;
          const dyP = node.y - pointer.y;
          const distP = Math.hypot(dxP, dyP);
          let cursorPush = 0;
          if (distP < 110 && pointer.y > baseWaterY - 20) {
            cursorPush = ((110 - distP) / 110) * pointer.vx * 0.04;
          }

          let fishPush = 0;
          for (let fIdx = 0; fIdx < sim.fish.length; fIdx++) {
            const fish = sim.fish[fIdx];
            const dFish = Math.hypot(node.x - fish.x, node.y - fish.y);
            if (dFish < 75) {
              fishPush += ((75 - dFish) / 75) * fish.vx * 0.025;
            }
          }

          node.x += (currentForce + cursorPush + fishPush) * dt * 3.2;
          node.y -= 18 * dt;

          const dx = node.x - prev.x;
          const dy = node.y - prev.y;
          const d = Math.hypot(dx, dy) || 1;
          node.x = prev.x + (dx / d) * k.segLen;
          node.y = prev.y + (dy / d) * k.segLen;
        }
      }

      if (sim.crab) {
        const c = sim.crab;
        const lookTargetX = pointer.x > 0 ? pointer.x : sim.digits[0]?.x || c.x;
        const lookTargetY = pointer.y > 0 ? pointer.y : sim.digits[0]?.y || c.y - 80;
        const dxEye = lookTargetX - c.x;
        const dyEye = lookTargetY - c.y;
        const dEye = Math.hypot(dxEye, dyEye) || 1;
        c.eyeLookX = (dxEye / dEye) * 1.4;
        c.eyeLookY = (dyEye / dEye) * 1.1;

        if (c.pauseTimer > 0) {
          c.pauseTimer -= dt;
          c.clawSnap = Math.sin(sim.time * 9) * 0.25;
        } else {
          c.x += c.dir * c.vx * dt;
          c.legPhase += dt * 11;
          c.clawSnap = Math.sin(sim.time * 3.5) * 0.08;

          const distCursor = Math.hypot(pointer.x - c.x, pointer.y - c.y);
          if (distCursor < 95 && pointer.y > baseWaterY) {
            c.dir = pointer.x > c.x ? -1 : 1;
            c.vx = 64;
            c.clawSnap = Math.sin(sim.time * 18) * 0.32;
          } else {
            c.vx += (26 - c.vx) * dt * 2;
            if (Math.random() < 0.005) {
              c.pauseTimer = 0.8 + Math.random() * 1.6;
            }
          }

          if (c.x < 75) {
            c.x = 75;
            c.dir = 1;
          } else if (c.x > w - 75) {
            c.x = w - 75;
            c.dir = -1;
          }
        }
        c.y = seabedY - 12;
      }

      for (let idx = 0; idx < sim.fish.length; idx++) {
        const f = sim.fish[idx];
        let steerX = 0;
        let steerY = 0;

        let nearestFood = null;
        let minFoodDist = 260;
        for (let k = 0; k < sim.food.length; k++) {
          const fd = sim.food[k];
          const dist = Math.hypot(fd.x - f.x, fd.y - f.y);
          if (dist < minFoodDist) {
            minFoodDist = dist;
            nearestFood = fd;
          }
        }

        if (nearestFood) {
          const dx = nearestFood.x - f.x;
          const dy = nearestFood.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          steerX += (dx / d) * 190;
          steerY += (dy / d) * 190;

          if (d < 14 * f.scale) {
            const foodIdx = sim.food.indexOf(nearestFood);
            if (foodIdx !== -1) {
              sim.food.splice(foodIdx, 1);
              audioRef.current.playBubble(720 + Math.random() * 200, 0.035);
            }
          }
        } else {
          let alignX = 0;
          let alignY = 0;
          let cohX = 0;
          let cohY = 0;
          let count = 0;
          for (let j = 0; j < sim.fish.length; j++) {
            if (idx === j) continue;
            const other = sim.fish[j];
            const d = Math.hypot(other.x - f.x, other.y - f.y);
            if (d < 135) {
              alignX += other.vx;
              alignY += other.vy;
              cohX += other.x;
              cohY += other.y;
              count++;
              if (d < 36) {
                steerX -= ((other.x - f.x) / (d || 1)) * 62;
                steerY -= ((other.y - f.y) / (d || 1)) * 62;
              }
            }
          }
          if (count > 0) {
            steerX += (alignX / count - f.vx) * 0.45 + (cohX / count - f.x) * 0.22;
            steerY += (alignY / count - f.vy) * 0.45 + (cohY / count - f.y) * 0.22;
          }

          steerY += Math.sin(sim.time * 1.4 + idx * 1.9) * 16;
        }

        for (let dIdx = 0; dIdx < sim.digits.length; dIdx++) {
          const dig = sim.digits[dIdx];
          const dxDig = f.x - dig.x;
          const dyDig = f.y - dig.y;
          const distDig = Math.hypot(dxDig, dyDig);
          const avoidR = dig.radius * 1.15 + 24;
          if (distDig < avoidR && distDig > 0.1) {
            const push = ((avoidR - distDig) / avoidR) * 195;
            steerX += (dxDig / distDig) * push;
            steerY += (dyDig / distDig) * push;
          }
        }

        const dxCur = f.x - pointer.x;
        const dyCur = f.y - pointer.y;
        const distCur = Math.hypot(dxCur, dyCur);
        if (distCur < 115 && pointer.y > baseWaterY - 10) {
          const fleePush = ((115 - distCur) / 115) * 260;
          steerX += (dxCur / (distCur || 1)) * fleePush;
          steerY += (dyCur / (distCur || 1)) * fleePush;
          f.panicTimer = Math.max(f.panicTimer, 0.5);
        }

        const surfaceY = getWaterHeightAt(f.x) + 28;
        const marginX = 75;
        if (f.x < marginX) steerX += (marginX - f.x) * 3.5;
        if (f.x > w - marginX) steerX -= (f.x - (w - marginX)) * 3.5;
        if (f.y < surfaceY) steerY += (surfaceY - f.y) * 5.2;
        if (f.y > seabedY - 34) steerY -= (f.y - (seabedY - 34)) * 5.2;

        f.vx += steerX * dt;
        f.vy += steerY * dt;

        if (f.panicTimer > 0) f.panicTimer -= dt;
        const maxSpeed = f.panicTimer > 0 ? f.speedBase * 2.1 : f.speedBase * 1.35;
        const minSpeed = f.speedBase * 0.55;
        const spd = Math.hypot(f.vx, f.vy) || 1;
        if (spd > maxSpeed) {
          f.vx = (f.vx / spd) * maxSpeed;
          f.vy = (f.vy / spd) * maxSpeed;
        } else if (spd < minSpeed) {
          f.vx = (f.vx / spd) * minSpeed;
          f.vy = (f.vy / spd) * minSpeed;
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.tailPhase += dt * (4.5 + spd * 0.09);
      }

      for (let i = sim.bubbles.length - 1; i >= 0; i--) {
        const b = sim.bubbles[i];
        b.y += b.vy * dt;
        b.x += Math.sin(sim.time * 3.2 + b.wobblePhase) * 14 * dt;
        if (b.y < getWaterHeightAt(b.x) + 2) {
          if (sim.bubbles.length > 18) {
            sim.bubbles.splice(i, 1);
          } else {
            b.x = Math.random() * w;
            b.y = seabedY - 6;
            b.r = 1.5 + Math.random() * 3.5;
          }
        }
      }

      for (let i = sim.food.length - 1; i >= 0; i--) {
        const fd = sim.food[i];
        fd.y += fd.vy * dt;
        fd.x += (fd.vx + Math.sin(sim.time * 2.5 + fd.phase) * 10) * dt;
        fd.vx *= 0.98;
        if (fd.y > seabedY - 6) {
          sim.food.splice(i, 1);
        }
      }

      for (let i = sim.splashes.length - 1; i >= 0; i--) {
        const sp = sim.splashes[i];
        sp.vy += 680 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt * 1.1;
        if (sp.life <= 0 || (sp.vy > 0 && sp.y > getWaterHeightAt(sp.x) + 12)) {
          sim.splashes.splice(i, 1);
        }
      }

      pointer.vx *= 0.86;
      pointer.vy *= 0.86;

      const buildWaterPath = () => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, springs[0].y);
        for (let i = 0; i < springs.length - 1; i++) {
          const xc = (springs[i].x + springs[i + 1].x) * 0.5;
          const yc = (springs[i].y + springs[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(springs[i].x, springs[i].y, xc, yc);
        }
        ctx.lineTo(w, springs[springs.length - 1].y);
        ctx.lineTo(w, h);
        ctx.closePath();
      };

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#070B14');
      bgGrad.addColorStop(0.48, '#0B1526');
      bgGrad.addColorStop(1, '#081822');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const glowGrad = ctx.createRadialGradient(
        w * 0.5,
        baseWaterY,
        10,
        w * 0.5,
        baseWaterY,
        w * 0.52
      );
      glowGrad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
      glowGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.04)');
      glowGrad.addColorStop(1, 'rgba(7, 11, 20, 0)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      buildWaterPath();
      ctx.clip();

      const waterBodyGrad = ctx.createLinearGradient(0, baseWaterY, 0, h);
      waterBodyGrad.addColorStop(0, '#0E3A4D');
      waterBodyGrad.addColorStop(0.45, '#083344');
      waterBodyGrad.addColorStop(0.85, '#062C34');
      waterBodyGrad.addColorStop(1, '#042F2E');
      ctx.fillStyle = waterBodyGrad;
      ctx.fillRect(0, baseWaterY - 80, w, h - baseWaterY + 80);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rayCount = 6;
      for (let r = 0; r < rayCount; r++) {
        const rayX =
          ((r + 0.5) / rayCount) * w + Math.sin(sim.time * 0.55 + r * 1.4) * 55;
        const rayTopW = 36 + (r % 3) * 18;
        const rayBotW = rayTopW * 2.8;
        const rayGrad = ctx.createLinearGradient(rayX, baseWaterY, rayX + 45, seabedY);
        rayGrad.addColorStop(0, 'rgba(125, 211, 252, 0.13)');
        rayGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.04)');
        rayGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rayX - rayTopW * 0.5, baseWaterY - 40);
        ctx.lineTo(rayX + rayTopW * 0.5, baseWaterY - 40);
        ctx.lineTo(rayX + rayBotW * 0.65 + 45, seabedY + 20);
        ctx.lineTo(rayX - rayBotW * 0.35 + 45, seabedY + 20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      sim.kelp.forEach((k: any) => {
        if (k.layer === 'back') drawKelpBlade(ctx, k);
      });

      sim.fish.forEach((f: any) => {
        if (f.layer === 'back') drawFish(ctx, f);
      });

      drawSeabed(ctx, w, h, seabedY, sim.pebbles, sim.rocks, sim.time);

      if (sim.crab) {
        drawCrab(ctx, sim.crab);
      }

      ctx.restore();

      sim.digits.forEach((d: any) => {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        const drawW = d.width * 1.48;
        const drawH = d.height * 1.48;
        ctx.drawImage(d.sprite, -drawW / 2, -drawH / 2, drawW, drawH);

        if (d.wetness > 0.1) {
          ctx.fillStyle = `rgba(186, 230, 253, ${d.wetness * 0.12})`;
          ctx.beginPath();
          ctx.ellipse(
            -d.width * 0.12,
            -d.height * 0.15,
            d.width * 0.25,
            d.height * 0.35,
            -0.2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.restore();
      });

      ctx.save();
      buildWaterPath();
      ctx.clip();

      const fgTint = ctx.createLinearGradient(0, baseWaterY, 0, h);
      fgTint.addColorStop(0, 'rgba(14, 116, 144, 0.30)');
      fgTint.addColorStop(0.5, 'rgba(8, 51, 68, 0.24)');
      fgTint.addColorStop(1, 'rgba(4, 47, 46, 0.34)');
      ctx.fillStyle = fgTint;
      ctx.fillRect(0, baseWaterY - 80, w, h - baseWaterY + 80);

      sim.fish.forEach((f: any) => {
        if (f.layer === 'front') drawFish(ctx, f);
      });

      sim.kelp.forEach((k: any) => {
        if (k.layer === 'front') drawKelpBlade(ctx, k);
      });

      sim.food.forEach((fd: any) => {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(fd.x, fd.y, fd.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.arc(fd.x - fd.r * 0.3, fd.y - fd.r * 0.3, fd.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      });

      sim.bubbles.forEach((b: any) => {
        ctx.save();
        ctx.strokeStyle = `rgba(224, 242, 254, ${b.alpha})`;
        ctx.fillStyle = `rgba(186, 230, 253, ${b.alpha * 0.28})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, b.alpha + 0.3)})`;
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, b.r * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, springs[0].y);
      for (let i = 0; i < springs.length - 1; i++) {
        const xc = (springs[i].x + springs[i + 1].x) * 0.5;
        const yc = (springs[i].y + springs[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(springs[i].x, springs[i].y, xc, yc);
      }
      ctx.lineTo(w, springs[springs.length - 1].y);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = 7;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();

      sim.splashes.forEach((sp: any) => {
        ctx.fillStyle = `rgba(186, 230, 253, ${Math.max(0, sp.life * 0.88)})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      });

      animFrameId = requestAnimationFrame(stepAndRender);
    };

    animFrameId = requestAnimationFrame(stepAndRender);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [initSimulation, getWaterHeightAt, triggerSplash]);

  const getPointerPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.MouseEvent | React.TouchEvent) => {
    const pos = getPointerPos(e);
    const sim = simRef.current;
    sim.pointer.isDown = true;
    sim.pointer.x = pos.x;
    sim.pointer.y = pos.y;
    sim.pointer.downTime = sim.time;
    sim.pointer.movedDist = 0;

    audioRef.current.init();

    // Check if pointer grabbed a 3D digit
    for (let i = 0; i < sim.digits.length; i++) {
      const d = sim.digits[i];
      const dist = Math.hypot(d.x - pos.x, d.y - pos.y);
      if (dist < d.radius * 1.25) {
        sim.pointer.grabbedDigit = d;
        sim.pointer.grabOffsetX = d.x - pos.x;
        sim.pointer.grabOffsetY = d.y - pos.y;
        d.vx = 0;
        d.vy = 0;
        d.vAngle = 0;
        audioRef.current.playTossChime();
        break;
      }
    }
  };

  const handlePointerMove = (e: React.MouseEvent | React.TouchEvent) => {
    const pos = getPointerPos(e);
    const sim = simRef.current;
    const p = sim.pointer;
    p.vx = pos.x - p.x;
    p.vy = pos.y - p.y;
    p.movedDist += Math.hypot(p.vx, p.vy);
    p.x = pos.x;
    p.y = pos.y;

    if (Math.hypot(p.vx, p.vy) > 18 && Math.random() < 0.35) {
      const waterY = getWaterHeightAt(pos.x);
      if (Math.abs(pos.y - waterY) < 35) {
        triggerSplash(pos.x, p.vy * 0.45, 28, false);
      }
    }
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    const p = sim.pointer;
    p.isDown = false;
    if (p.grabbedDigit) {
      const d = p.grabbedDigit;
      d.vx = p.vx * 24;
      d.vy = p.vy * 24;
      p.grabbedDigit = null;
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getPointerPos(e);
    const sim = simRef.current;
    if (sim.pointer.movedDist < 8) {
      handleDropFood(pos.x, pos.y);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[640px] bg-[#070B14] text-slate-100 flex flex-col overflow-hidden select-none font-sans"
      style={{ height: "100%" }}
    >
      <header className="absolute top-0 left-0 right-0 z-30 px-5 py-4 flex items-center justify-between gap-4 pointer-events-auto bg-gradient-to-b from-[#070B14]/90 via-[#070B14]/50 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-400">
            <Fish className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-400/90">{brandName}</div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-white">{headline}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const active = audioRef.current.toggle();
              setSoundOn(active);
              showToast(active ? 'Aquatic audio ambience enabled' : 'Audio muted');
            }}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all ${soundOn ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40 shadow-sm' : 'bg-slate-900/80 text-slate-300 border-slate-700/60 hover:bg-slate-800'}`}
            title="Toggle aquatic sound synthesizer"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            <span className="hidden sm:inline">{soundOn ? 'Sound On' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={handleShakeWindow}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/60 flex items-center gap-1.5 transition-all shadow-sm"
            title="Stir the aquarium water"
          >
            <Waves className="w-4 h-4 text-cyan-400 animate-pulse" />
            <span className="hidden sm:inline">Stir Water</span>
          </button>

          <button
            type="button"
            onClick={handleResetDigits}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/60 flex items-center gap-1.5 transition-all shadow-sm"
            title="Reset 404 digits"
          >
            <RotateCcw className="w-4 h-4 text-cyan-400" />
            <span className="hidden sm:inline">Reset Digits</span>
          </button>

          <button
            type="button"
            onClick={handleReturnHome}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center gap-1.5 transition-all shadow-md shadow-cyan-500/20 font-bold"
          >
            <Home className="w-4 h-4" />
            <span>{ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="absolute inset-0 z-10 cursor-crosshair">
        <canvas
          ref={canvasRef}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
          onClick={handleCanvasClick}
          className="w-full h-full block touch-none"
        />
      </div>

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 pointer-events-none text-center px-4 max-w-lg">
        <p className="text-xs sm:text-sm font-medium text-slate-300 drop-shadow-md bg-slate-950/40 backdrop-blur-md px-4 py-2 rounded-2xl border border-slate-700/40">
          {subtitle}
        </p>
      </div>

      {toastMsg && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900/90 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-semibold shadow-xl backdrop-blur-md animate-fade-in">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

function drawSeabed(ctx: CanvasRenderingContext2D, w: number, h: number, seabedY: number, pebbles: any[], rocks: any[], time: number) {
  const seabedGrad = ctx.createLinearGradient(0, seabedY, 0, h);
  seabedGrad.addColorStop(0, '#0F292A');
  seabedGrad.addColorStop(0.3, '#081C20');
  seabedGrad.addColorStop(1, '#030E12');
  ctx.fillStyle = seabedGrad;
  ctx.fillRect(0, seabedY, w, h - seabedY);

  ctx.strokeStyle = '#14B8A6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, seabedY);
  for (let x = 0; x <= w; x += 32) {
    const wave = Math.sin(x * 0.04 + time * 0.5) * 3;
    ctx.lineTo(x, seabedY + wave);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.stroke();

  rocks.forEach((r) => {
    ctx.fillStyle = r.shade;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.rx, r.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });

  pebbles.forEach((p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawKelpBlade(ctx: CanvasRenderingContext2D, k: any) {
  const nodes = k.nodes;
  if (nodes.length < 2) return;

  ctx.save();
  ctx.lineWidth = k.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const grad = ctx.createLinearGradient(k.baseX, k.baseY, k.baseX, nodes[nodes.length - 1].y);
  grad.addColorStop(0, k.colorBottom);
  grad.addColorStop(1, k.colorTop);
  ctx.strokeStyle = grad;

  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length; i++) {
    const xc = (nodes[i - 1].x + nodes[i].x) * 0.5;
    const yc = (nodes[i - 1].y + nodes[i].y) * 0.5;
    ctx.quadraticCurveTo(nodes[i - 1].x, nodes[i - 1].y, xc, yc);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFish(ctx: CanvasRenderingContext2D, f: any) {
  ctx.save();
  ctx.translate(f.x, f.y);
  const angle = Math.atan2(f.vy, f.vx);
  ctx.rotate(angle);
  const facingLeft = Math.abs(angle) > Math.PI / 2;
  if (facingLeft) {
    ctx.scale(1, -1);
  }

  const s = f.scale;
  const sp = f.species;

  const tailSway = Math.sin(f.tailPhase) * 6;
  ctx.fillStyle = sp.tailAccent;
  ctx.beginPath();
  ctx.moveTo(-18 * s, 0);
  ctx.lineTo((-28 - Math.abs(tailSway)) * s, -12 * s);
  ctx.lineTo((-26 - Math.abs(tailSway)) * s, 12 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = sp.bodyTop;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = sp.bodyMid;
  ctx.beginPath();
  ctx.ellipse(2 * s, 1 * s, 15 * s, 6.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = sp.bodyBelly;
  ctx.beginPath();
  ctx.ellipse(4 * s, 3 * s, 11 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = sp.finColor;
  ctx.beginPath();
  ctx.moveTo(2 * s, -9 * s);
  ctx.lineTo(8 * s, -16 * s);
  ctx.lineTo(12 * s, -8 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(10 * s, -2 * s, 3.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(11 * s, -2 * s, 1.4 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCrab(ctx: CanvasRenderingContext2D, c: any) {
  ctx.save();
  ctx.translate(c.x, c.y);
  const s = c.scale;

  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(0, -5 * s, 16 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(0, -6 * s, 13 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(-4 * s, -12 * s, 3 * s, 0, Math.PI * 2);
  ctx.arc(4 * s, -12 * s, 3 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-4 * s + c.eyeLookX * s, -12 * s + c.eyeLookY * s, 1.2 * s, 0, Math.PI * 2);
  ctx.arc(4 * s + c.eyeLookX * s, -12 * s + c.eyeLookY * s, 1.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
