import { type ReactNode } from "react";

/**
 * HomeRoot — the single wrapper for everything inside / (home page).
 *
 * Owns `data-home` on the root. The marketing landing keeps its dark
 * Archway palette (scoped to [data-home] in globals.css).
 * Performance pass: no glossy background layer, no theme crossfade,
 * no device-tier detection.
 *
 * Server component on purpose: it renders one div and nothing else, so making
 * it a client boundary would ship JavaScript to paint a background. `LivePulse`
 * is the only island on this page.
 */
export function HomeRoot({ children }: { children: ReactNode }) {
  return (
    <div
      data-home=""
      className="home-root min-h-dvh selection:bg-[rgba(251,191,36,0.3)]"
    >
      {children}
    </div>
  );
}
