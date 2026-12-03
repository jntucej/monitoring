/**
 * Gate Monitor UI environment modes.
 *
 * Three modes are supported:
 *   mock        — deterministic, backend-free synthetic institution (default in dev)
 *   integration — a locally running API that implements the same contract
 *   production  — the deployed system (never used by the UI Studio)
 *
 * There is deliberately no fallback chain. If a mode is selected and its
 * transport is unavailable, the caller must surface an error. Silent
 * degradation from a real API to synthetic data would make simulated
 * institutional information indistinguishable from live information.
 */

export const GATE_MODES = ["mock", "integration", "production"] as const;

export type GateMode = (typeof GATE_MODES)[number];

export const GATE_MODE_LABEL: Record<GateMode, string> = {
  mock: "Mock",
  integration: "Integration",
  production: "Production",
};

export function isGateMode(value: unknown): value is GateMode {
  return (
    typeof value === "string" &&
    (GATE_MODES as readonly string[]).includes(value)
  );
}

/** Normalise an untrusted env value. An unknown value is never guessed. */
export function normalizeGateMode(value: string | null | undefined): GateMode {
  const normalized = value?.trim().toLowerCase();
  return isGateMode(normalized) ? normalized : "production";
}

/**
 * The mode the *server* is running in.
 *
 * A production build always resolves to production, even if a stale
 * `NEXT_PUBLIC_GATE_MODE=mock` is present in the environment. This is the
 * hard boundary that keeps the simulation engine out of a deployed build.
 */
export function resolveGateMode(): GateMode {
  if (process.env.NODE_ENV === "production") return "production";
  if (process.env.NEXT_PUBLIC_GATE_MODE) {
    return normalizeGateMode(process.env.NEXT_PUBLIC_GATE_MODE);
  }
  return process.env.NODE_ENV === "development" ? "mock" : "production";
}

/** The mode exposed to client components. Mirrors resolveGateMode(). */
export function getPublicGateMode(): GateMode {
  if (process.env.NODE_ENV === "production") return "production";
  if (process.env.NEXT_PUBLIC_GATE_MODE) {
    return normalizeGateMode(process.env.NEXT_PUBLIC_GATE_MODE);
  }
  return process.env.NODE_ENV === "development" ? "mock" : "production";
}

/**
 * The UI Studio is a development surface. It is unavailable in production
 * builds regardless of environment variables, and unavailable when the
 * selected mode is production.
 */
export function isStudioEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && resolveGateMode() !== "production";
}

/**
 * True when a deployment is (incorrectly) configured for mock mode.
 * Used by the isolation quality gate to fail loudly instead of shipping
 * simulated data.
 */
export function isMockEnabledInProduction(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    normalizeGateMode(process.env.NEXT_PUBLIC_GATE_MODE) === "mock"
  );
}
