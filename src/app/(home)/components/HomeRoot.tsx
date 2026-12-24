import { type CSSProperties, type ReactNode } from "react";

/**
 * HomeRoot — the single wrapper for everything inside / (home page).
 *
 * Owns `data-home` on the root. The landing is always white: the `--home-*`
 * palette is inlined here so no per-user console theme, persisted
 * `html[data-theme]`/`html[data-mode]`, or stale stylesheet can darken it.
 * Performance pass: no glossy background layer, no theme crossfade,
 * no device-tier detection.
 *
 * Server component on purpose: it renders one div and nothing else, so making
 * it a client boundary would ship JavaScript to paint a background. `LivePulse`
 * is the only island on this page.
 */
const HOME_LIGHT_VARS = {
  backgroundColor: "#FFFFFF",
  color: "#111827",
  colorScheme: "light",
  "--color-canvas": "#FFFFFF",
  "--color-bg-base": "#FFFFFF",
  "--home-bg-base": "#FFFFFF",
  "--home-bg-elev-1": "#FFFFFF",
  "--home-bg-elev-2": "#FFFFFF",
  "--home-bg-hover": "rgba(180, 83, 9, 0.08)",
  "--home-text-primary": "#111827",
  "--home-text-secondary": "#374151",
  "--home-text-muted": "#5A6472",
  "--home-border-soft": "#D5DAE1",
  "--home-border-hard": "#6B7280",
  "--home-border-gold": "rgba(180, 83, 9, 0.40)",
  "--home-accent-gold": "#B45309",
  "--home-accent-gold-hover": "#92400E",
  "--home-accent-mint": "#047857",
  "--home-accent-rose": "#BE123C",
  "--home-accent-amber": "#B45309",
  "--home-accent-indigo": "#B45309",
  "--home-accent-steel": "#047857",
  "--home-accent-crimson": "#BE123C",
  "--home-accent-navy": "#111827",
} as CSSProperties;

export function HomeRoot({ children }: { children: ReactNode }) {
  return (
    <div
      data-home=""
      style={HOME_LIGHT_VARS}
      className="home-root min-h-dvh bg-white text-[#111827] selection:bg-[rgba(180,83,9,0.2)]"
    >
      {children}
    </div>
  );
}
