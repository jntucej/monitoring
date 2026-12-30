// src/lib/ist-date.ts
// Pure IST date helpers — ZERO dependencies (no pg, no crypto, no node
// builtins) so client components can import them without dragging the
// Postgres driver into the browser bundle. (The originals lived in
// class-session.ts, which top-level-imports @/lib/postgres — importing a
// date util from there forced webpack to bundle `pg` for client pages,
// breaking the build with "Can't resolve dns/net/tls".)

/** A Date in IST (UTC+5:30, fixed offset) as YYYY-MM-DD. */
export function toISTDate(d: Date): string {
  // IST is UTC+5:30, fixed offset, so a date string in IST is stable.
  return new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Cron-friendly IST date for "now". */
export function toISTDateForCron(now: Date): string {
  return toISTDate(now);
}
