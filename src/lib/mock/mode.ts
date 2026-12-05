// Frontend-independence (U2/U3): a dev-only mock mode so the whole Gate Monitor
// UI can be developed on a Mac with NO backend (no Postgres/Redis/Docker/Debian).
//
// The mode flag is read once from env. It is intentionally a NO-OP in any
// production build: `NEXT_PUBLIC_APP_MODE` is inlined at build time, and we
// additionally guard on NODE_ENV so that even if the var leaked into a prod
// build it would never activate. Production auth/RBAC are untouched — mock
// mode ONLY affects the client-side fetch layer in dev.

export type AppMode = "mock" | "integrated";

function resolveMode(): AppMode {
  if (typeof process === "undefined") return "integrated";
  const raw =
    process.env.NEXT_PUBLIC_APP_MODE ?? process.env.APP_MODE ?? "integrated";
  const mode: AppMode = raw === "mock" ? "mock" : "integrated";
  // Hard safety gate: never run mock in a production build, no matter what
  // the env says. This is the "no production auth bypass" safeguard.
  if (process.env.NODE_ENV === "production") return "integrated";
  return mode;
}

export function isMockMode(): boolean {
  return resolveMode() === "mock";
}

export function getAppMode(): AppMode {
  return resolveMode();
}
