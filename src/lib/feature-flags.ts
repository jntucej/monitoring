/**
 * Feature Flags — data-driven production feature-flag defaults.
 * 
 * Reads from config_feature_flags (migration 20280102000001).
 * Falls back to documented defaults (docs/env.production.example) when
 * the row is absent. Operators override rows without a code change.
 * 
 * Usage: import { getFlag, getAllFlags } from "@/lib/feature-flags";
 *        const pinRequired = await getFlag("KIOSK_SESSION_REQUIRE_PIN");
 * 
 * All flags return boolean or string; booleans are parsed from "true"/"false".
 */

import { query } from "@/lib/postgres";

export interface FeatureFlagRow {
  flag_key: string;
  flag_value: string;
  description: string | null;
}

const DOCUMENTED_DEFAULTS: Record<string, string> = {
  KIOSK_SESSION_REQUIRE_PIN: "true",
  TRUSTED_KIOSK_IPS: "",
  EXIT_FLOW_FAIL_OPEN: "false",
  NEXT_PUBLIC_ALLOW_MOCK_WS: "false",
  ENABLE_MOCK_ANALYTICS: "false",
  ALLOW_DEMO_ANALYTICS: "false",
  ALLOW_MOCK_WS: "false",
};

let cachedFlags: Map<string, FeatureFlagRow> | null = null;
let cacheTs = 0;
const CACHE_TTL_MS = 60_000;

/** Fetch all flags from config table (cached). */
async function fetchFlags(): Promise<Map<string, FeatureFlagRow>> {
  const now = Date.now();
  if (cachedFlags && now - cacheTs < CACHE_TTL_MS) {
    return cachedFlags;
  }
  const map = new Map<string, FeatureFlagRow>();
  try {
    const { rows } = await query<FeatureFlagRow>(
      `SELECT flag_key, flag_value, description
         FROM public.config_feature_flags
        ORDER BY flag_key`,
      [],
    );
    for (const r of rows) {
      map.set(r.flag_key, r);
    }
  } catch {
    // Table not migrated yet or DB unreachable → empty (fallback to docs)
  }
  cachedFlags = map;
  cacheTs = now;
  return map;
}

/** Get a single flag value, falling back to documented default. */
export async function getFlag(key: string): Promise<string> {
  const flags = await fetchFlags();
  const row = flags.get(key);
  if (row?.flag_value !== undefined && row.flag_value !== "") {
    return row.flag_value;
  }
  return DOCUMENTED_DEFAULTS[key] ?? "";
}

/** Get a single flag as boolean, falling back to documented default. */
export async function getFlagBool(key: string): Promise<boolean> {
  const val = await getFlag(key);
  return val === "true";
}

/** Get all flags (for admin UI / audit). */
export async function getAllFlags(): Promise<FeatureFlagRow[]> {
  const flags = await fetchFlags();
  // Merge with documented defaults for missing keys
  const result = Array.from(flags.values());
  for (const [key, def] of Object.entries(DOCUMENTED_DEFAULTS)) {
    if (!flags.has(key)) {
      result.push({ flag_key: key, flag_value: def, description: "Documented default" });
    }
  }
  return result;
}

/** Clear cache (call after admin updates config_feature_flags). */
export function clearFeatureFlagCache(): void {
  cachedFlags = null;
  cacheTs = 0;
}
