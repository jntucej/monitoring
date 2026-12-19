import { type ReactNode } from "react";

/**
 * HomeRoot — the single wrapper for everything inside / (home page).
 *
 * Owns `data-home` on the root. The landing uses the same light/white
 * palette as the login page (scoped to [data-home] in globals.css).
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
      className="home-root min-h-dvh selection:bg-[rgba(180,83,9,0.2)]"
    >
      {children}
    </div>
  );
}
