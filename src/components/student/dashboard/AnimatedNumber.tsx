"use client";

import { useCallback, useEffect, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";

interface AnimatedNumberProps {
  value: number | null | undefined;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  fallback?: string;
  className?: string;
}

function format(
  value: number,
  decimals: number,
  prefix: string,
  suffix: string,
): string {
  const rounded =
    decimals > 0 ? Number(value.toFixed(decimals)) : Math.round(value);
  return `${prefix}${rounded.toLocaleString("en-IN")}${suffix}`;
}

/**
 * Lightweight count-up figure. Renders the final value on first paint (so
 * SSR and reduced-motion users never see a zero), then animates from the
 * previous value on updates. Text-only — no layout thrash.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  fallback = "—",
  className,
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const previousRef = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();
  const hasValue = value != null && Number.isFinite(value);

  const renderStatic = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    node.textContent = hasValue
      ? format(value, decimals, prefix, suffix)
      : fallback;
  }, [decimals, fallback, hasValue, prefix, suffix, value]);

  useEffect(() => {
    if (!hasValue) {
      renderStatic();
      return;
    }
    const node = ref.current;
    if (!node) return;
    const target = value;
    const from = previousRef.current;
    if (reduceMotion || from === null || from === target) {
      node.textContent = format(target, decimals, prefix, suffix);
      previousRef.current = target;
      return;
    }
    const controls = animate(from, target, {
      duration: 0.65,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        node.textContent = format(latest, decimals, prefix, suffix);
      },
      onComplete: () => {
        node.textContent = format(target, decimals, prefix, suffix);
      },
    });
    previousRef.current = target;
    return () => controls.stop();
  }, [decimals, hasValue, prefix, reduceMotion, renderStatic, suffix, value]);

  return (
    <span ref={ref} className={className}>
      {hasValue ? format(value, decimals, prefix, suffix) : fallback}
    </span>
  );
}

export default AnimatedNumber;
