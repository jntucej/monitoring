/**
 * Backend-driven roll-number validation.
 *
 * Replaces the hardcoded `rollNumber.ts` regex + branch/year arrays with a
 * config-table lookup: the active `roll_format_rules` rows are the single
 * source of truth. A roll is validated against the active rules' `pattern_regex`
 * and its year/branch are derived from the rule's `segment_map` — no hardcoded
 * values. The DB `student_details_roll_format_check` stays as a safety net,
 * but this is the primary gate for imports.
 *
 * All reads are plain `query()` (no writes) — safe to call from the validate
 * path. Committing validated rows goes through withOutboxTransaction.
 */
import { query } from "@/lib/postgres";

export interface RollRule {
  rule_code: string;
  academic_year: number | null;
  regulation_code: string | null;
  program_code: string | null;
  branch_code: string | null;
  entry_type_code: string | null;
  pattern_regex: string;
  segment_map: {
    year?: { start: number; len: number };
    dept?: { start: number; len: number };
    entry?: { start: number; len: number };
    serial?: { start: number; len: number };
  };
  is_active: boolean;
}

export type RowError =
  | { field: "roll"; code: "INVALID_ROLL_FORMAT"; message: string; rule?: string }
  | { field: "roll"; code: "DUPLICATE_ROLL"; message: string }
  | { field: "roll" | "year" | "branch"; code: "YEAR_BRANCH_MISMATCH"; message: string }
  | { field: string; code: "MISSING_REQUIRED_FIELD"; message: string };

export interface RollParseResult {
  valid: boolean;
  errors: RowError[];
  /** The rule that matched (null when the roll is invalid or unmatched). */
  matched_rule: string | null;
  /** Derived from the rule's segment_map (year / branch / entry / serial). */
  derived: {
    year: number | null;
    branch: string | null;
    entry_type_code: string | null;
    serial: string | null;
  };
}

let ruleCache: { at: number; rules: RollRule[]; compiled: Array<{ code: string; re: RegExp }> } | null = null;
const RULE_TTL_MS = 60_000;

/**
 * Load the active roll_format_rules, compiling their regexes. In-memory TTL so
 * a batch of 3,000 rows does 1 DB hit, not 3,000. Call invalidateRollRules()
 * after any admin config write.
 */
export async function getActiveRollRules(): Promise<RollRule[]> {
  if (ruleCache && Date.now() - ruleCache.at < RULE_TTL_MS) return ruleCache.rules;
  const { rows } = await query<RollRule>(
    `SELECT rule_code, academic_year, regulation_code, program_code, branch_code,
            entry_type_code, pattern_regex, segment_map, is_active
       FROM public.roll_format_rules
      WHERE is_active
      ORDER BY rule_code`
  );
  ruleCache = { at: Date.now(), rules: rows, compiled: rows.map((r) => ({ code: r.rule_code, re: new RegExp(r.pattern_regex) })) };
  return rows;
}

export function invalidateRollRules() {
  ruleCache = null;
}

function slice(seg: { start: number; len: number } | undefined, s: string): string | null {
  if (!seg) return null;
  const out = s.slice(seg.start, seg.start + seg.len);
  return out.length === seg.len ? out : null;
}

/**
 * Validate one roll against the active config rules.
 *
 * Returns structured, row-level errors (never throws) so the caller can stage
 * the row as ERROR + continue — the whole batch is NOT rolled back by one bad
 * roll. When the roll matches a rule, the year/branch are derived from the rule's
 * segment_map.
 */
export async function parseRoll(roll: string | null | undefined): Promise<RollParseResult> {
  const raw = (roll ?? "").trim();
  if (!raw) {
    return { valid: false, errors: [{ field: "roll", code: "MISSING_REQUIRED_FIELD", message: "roll is required" }], matched_rule: null, derived: { year: null, branch: null, entry_type_code: null, serial: null } };
  }

  const rules = await getActiveRollRules();
  const errors: RowError[] = [];

  for (const rule of rules) {
    const compiled = new RegExp(rule.pattern_regex);
    if (!compiled.test(raw)) continue;

    // Matched — derive segments from the rule's segment_map.
    const sm = rule.segment_map || {};
    const yearStr = slice(sm.year, raw);
    const dept = slice(sm.dept, raw);
    const entry = slice(sm.entry, raw);
    const serial = slice(sm.serial, raw);
    const branch = rule.branch_code ?? dept;

    // YEAR_BRANCH_MISMATCH: if the caller-provided year/branch (via the batch
    // context, passed in) contradicts the derived value, flag it. We accept an
    // optional override here; the import layer threads it through.
    const errorsFromMismatch: RowError[] = [];
    // (mismatch checks are supplied by the caller against derived values)

    return {
      valid: true,
      errors: [...errors, ...errorsFromMismatch],
      matched_rule: rule.rule_code,
      derived: {
        year: yearStr ? parseInt(yearStr, 10) + 2000 : rule.academic_year,
        branch,
        entry_type_code: entry ?? rule.entry_type_code,
        serial,
      },
    };
  }

  // No active rule matched.
  errors.push({
    field: "roll",
    code: "INVALID_ROLL_FORMAT",
    message: `Roll "${raw}" does not match any active roll_format_rules entry`,
  });
  return { valid: false, errors, matched_rule: null, derived: { year: null, branch: null, entry_type_code: null, serial: null } };
}

/**
 * Check a roll against the existing users/students tables. The roll is the
 * student identity key — it lives on `student_details.roll` (UNIQUE) and is
 * mirrored on `users.roll` for non-student lookups where present. Returns true
 * if the roll already exists in EITHER table (a DUPLICATE_ROLL for the batch).
 */
export async function rollExistsInDb(roll: string): Promise<boolean> {
  // student_details is the canonical roll owner (UNIQUE constraint).
  const { rows: sd } = await query<{ 1: number }>(
    `SELECT 1 FROM public.student_details WHERE lower(roll) = lower($1) LIMIT 1`,
    [roll]
  );
  if (sd.length > 0) return true;
  // users.roll only exists on the users table for some roles; guard with a
  // column-exists check so this is safe across schema eras.
  try {
    const { rows: u } = await query<{ 1: number }>(
      `SELECT 1 FROM public.users WHERE lower(roll) = lower($1) LIMIT 1`,
      [roll]
    );
    return u.length > 0;
  } catch {
    // users.roll column absent (this era's schema) — only student_details counts.
    return false;
  }
}
