/**
 * src/lib/mess/block-categorization.ts
 *
 * Categorize hostel blocks by gender + block.  Boys hostel 1, Boys hostel 2,
 * Girls hostel 1, Girls hostel 2 — each has its own scan counters and a
 * standalone token-consumption dashboard.
 *
 * The `hostel_block` string on the user row is matched by prefix (e.g. "BH1",
 * "BH2", "GH1", "GH2").  Unknown blocks fall back to "UNASSIGNED" and are
 * tracked on the same dashboard so no one slips through uncounted.
 */

export type GenderBlock = "BH1" | "BH2" | "GH1" | "GH2" | "UNASSIGNED";

export const BLOCK_LABELS: Record<GenderBlock, string> = {
  BH1: "Boys Hostel 1",
  BH2: "Boys Hostel 2",
  GH1: "Girls Hostel 1",
  GH2: "Girls Hostel 2",
  UNASSIGNED: "Unassigned",
};

export const GENDER_BY_BLOCK: Record<GenderBlock, "male" | "female" | null> = {
  BH1: "male",
  BH2: "male",
  GH1: "female",
  GH2: "female",
  UNASSIGNED: null,
};

export function categorizeHostelBlock(raw: string | null | undefined): GenderBlock {
  if (!raw) return "UNASSIGNED";
  const normalized = raw.trim().toUpperCase();
  if (normalized.startsWith("BH1")) return "BH1";
  if (normalized.startsWith("BH2")) return "BH2";
  if (normalized.startsWith("GH1")) return "GH1";
  if (normalized.startsWith("GH2")) return "GH2";
  // Fallback: any B* block → treat as BH1, G* → GH1
  if (normalized.startsWith("B")) return "BH1";
  if (normalized.startsWith("G")) return "GH1";
  return "UNASSIGNED";
}

/** All blocks a standalone dashboard should track, in display order. */
export const ALL_BLOCKS: GenderBlock[] = ["BH1", "BH2", "GH1", "GH2", "UNASSIGNED"];
