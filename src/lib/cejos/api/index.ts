import type { AutopilotDataAdapter, RuntimeMode } from "../contracts";
import { mockAdapter } from "./mock-adapter";
import { liveAdapter } from "./live-adapter";

/**
 * Explicit CEJ OS adapter selection.
 *
 * Mode comes from NEXT_PUBLIC_CEJOS_MODE ("live" | "mock"). Default is mock
 * so the control plane is usable before the Rust runtime is deployed. Live
 * mode NEVER falls back to mock on failure — errors and unavailable
 * capabilities surface explicitly in the UI.
 *
 * In live mode NEXT_PUBLIC_CEJOS_MODE must be set at build time (Next.js
 * inlines NEXT_PUBLIC_* variables into the client bundle).
 */
export function resolveCejosMode(): RuntimeMode {
  const raw = (process.env.NEXT_PUBLIC_CEJOS_MODE ?? "mock").trim().toLowerCase();
  return raw === "live" ? "live" : "mock";
}

export const cejosMode: RuntimeMode = resolveCejosMode();

export const cejosAdapter: AutopilotDataAdapter =
  cejosMode === "live" ? liveAdapter : mockAdapter;

export { mockAdapter, liveAdapter };
