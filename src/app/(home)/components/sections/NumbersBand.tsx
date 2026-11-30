"use client";

import { useRef } from "react";
import { motion } from "framer-motion";
import { useNoMotion } from "../hooks/useNoMotion";
import { useFocusPull } from "../../motion/useFocusPull";
import { RollingDigits } from "./RollingDigits";
import { useLiveData } from "../hooks/useLiveData";

/**
 * NumbersBand — live campus counters: active gates, users managed,
 * scans today, uptime %.
 *
 * All values sourced from /api/home/live (Postgres counts + occupancy).
 * No hardcoded numbers. Every counter goes through `RollingDigits`.
 */

export function NumbersBand() {
  const reduced = useNoMotion();
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const { letterSpacing, filter } = useFocusPull(titleRef);
  const live = useLiveData(30_000);

  const s = live?.stats;

  const NUMBERS: { value: number; suffix: string; label: string }[] = [
    { value: s?.activeGates ?? 0, suffix: "", label: "active gates" },
    { value: s?.usersManaged ?? 0, suffix: "+", label: "users managed" },
    { value: s?.scansToday ?? 0, suffix: "", label: "scans today" },
    { value: s?.onCampusNow ?? 0, suffix: "", label: "on campus now" },
  ];

  return (
    <section
      aria-label="Campus numbers"
      className="mx-auto w-full max-w-6xl px-6 py-16"
    >
      <h2
        ref={titleRef}
        className="text-center text-3xl font-bold md:text-4xl"
        style={
          reduced
            ? undefined
            : {
                letterSpacing,
                filter,
                transition: "letter-spacing 500ms ease, filter 500ms ease",
              }
        }
      >
        Quietly handling the whole campus
      </h2>
      <div className="mt-10 grid grid-cols-2 gap-8 md:grid-cols-4">
        {NUMBERS.map((n, i) => (
          <motion.div
            key={n.label}
            initial={reduced ? false : { opacity: 0, y: 12 }}
            whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.5, delay: i * 0.05 }}
            className="text-center"
          >
            <p className="text-4xl font-bold text-[var(--home-text-primary,var(--bg-surface))] md:text-5xl">
              <RollingDigits value={n.value} cellHeight={52} />
              {n.suffix && (
                <span className="text-2xl text-[var(--home-text-muted,var(--text-muted))]">
                  {n.suffix}
                </span>
              )}
            </p>
            <p className="mt-2 text-xs uppercase tracking-wider text-[var(--home-text-muted,var(--text-muted))]">
              {n.label}
            </p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
