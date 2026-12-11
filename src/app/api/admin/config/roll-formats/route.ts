import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withApiChain } from "@/lib/api-chain";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { getActiveRollRules, invalidateRollRules, parseRoll } from "@/lib/roll-format-rules";

/**
 * /api/admin/config/roll-formats — backend-driven roll-number format config.
 *
 * The single source of truth for roll validation lives in
 * `public.roll_format_rules`. This endpoint lets admin/sysadmin add/edit/retire
 * roll formats (pattern + segment_map) WITHOUT a code deploy — so a new year,
 * branch, or entry-type is just an INSERT. The CSV import validator
 * (roll-format-rules.ts) reads these rules; no regex is hardcoded in import
 * or UI code.
 *
 * GET   — list all rules (active + draft).
 * POST  — create a rule (admin/sysadmin).
 * PATCH — update a rule (by rule_code) (admin/sysadmin).
 */

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  const { rows } = await query(
    `SELECT rule_code, description, academic_year, regulation_code, program_code,
            branch_code, entry_type_code, admission_year, year_of_study,
            pattern_regex, example_roll, segment_map, allowed_academic_statuses,
            allowed_student_types, is_active, created_at, updated_at
       FROM public.roll_format_rules
      ORDER BY is_active DESC, rule_code`
  );
  return ok({ rules: rows, count: rows.length });
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const ruleCode = String(body.rule_code ?? "").trim();
  const patternRegex = String(body.pattern_regex ?? "").trim();
  if (!ruleCode || !patternRegex) {
    return fail("MISSING_FIELDS", "rule_code and pattern_regex are required", 400);
  }
  // Validate the regex actually compiles before persisting (a broken regex would
  // poison every import run).
  try {
    new RegExp(patternRegex);
  } catch (e) {
    return fail("INVALID_REGEX", `pattern_regex does not compile: ${e instanceof Error ? e.message : String(e)}`, 400);
  }
  try {
    await query(
      `INSERT INTO public.roll_format_rules
         (rule_code, description, academic_year, regulation_code, program_code,
          branch_code, entry_type_code, admission_year, year_of_study,
          pattern_regex, example_roll, segment_map, allowed_academic_statuses,
          allowed_student_types, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        ruleCode,
        body.description ?? null,
        body.academic_year ?? null,
        body.regulation_code ?? null,
        body.program_code ?? null,
        body.branch_code ?? null,
        body.entry_type_code ?? null,
        body.admission_year ?? null,
        body.year_of_study ?? null,
        patternRegex,
        body.example_roll ?? null,
        JSON.stringify(body.segment_map ?? {}),
        body.allowed_academic_statuses ? JSON.stringify(body.allowed_academic_statuses) : null,
        body.allowed_student_types ? JSON.stringify(body.allowed_student_types) : null,
        body.is_active ?? true,
      ]
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("duplicate") || msg.includes("roll_format_rules_rule_code_key")) {
      return fail("DUPLICATE_RULE_CODE", `A rule with rule_code "${ruleCode}" already exists`, 409);
    }
    throw e;
  }
  invalidateRollRules(); // the validator must pick up the new rule immediately
  return ok({ created: ruleCode }, 201);
}

async function handlePatch(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const ruleCode = String(body.rule_code ?? "").trim();
  if (!ruleCode) return fail("MISSING_FIELDS", "rule_code is required", 400);

  // If a new regex is supplied, validate it compiles.
  if (body.pattern_regex) {
    try {
      new RegExp(String(body.pattern_regex));
    } catch (e) {
      return fail("INVALID_REGEX", `pattern_regex does not compile: ${e instanceof Error ? e.message : String(e)}`, 400);
    }
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const setCol = (col: string, val: unknown) => {
    if (val === undefined) return;
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };
  setCol("description", body.description);
  setCol("academic_year", body.academic_year);
  setCol("regulation_code", body.regulation_code);
  setCol("program_code", body.program_code);
  setCol("branch_code", body.branch_code);
  setCol("entry_type_code", body.entry_type_code);
  setCol("admission_year", body.admission_year);
  setCol("year_of_study", body.year_of_study);
  setCol("pattern_regex", body.pattern_regex);
  setCol("example_roll", body.example_roll);
  if (body.segment_map !== undefined) setCol("segment_map", JSON.stringify(body.segment_map));
  if (body.allowed_academic_statuses !== undefined) setCol("allowed_academic_statuses", JSON.stringify(body.allowed_academic_statuses));
  if (body.allowed_student_types !== undefined) setCol("allowed_student_types", JSON.stringify(body.allowed_student_types));
  setCol("is_active", body.is_active);

  if (sets.length === 0) return fail("NO_FIELDS", "No updatable fields supplied", 400);

  params.push(ruleCode);
  const { rowCount } = await query(
    `UPDATE public.roll_format_rules SET ${sets.join(", ")} WHERE rule_code = $${params.length}`,
    params
  );
  if ((rowCount ?? 0) === 0) return fail("RULE_NOT_FOUND", `No rule with rule_code "${ruleCode}"`, 404);
  invalidateRollRules();
  return ok({ updated: ruleCode });
}

/**
 * POST /api/admin/config/roll-formats/test — dry-run a sample roll against the
 * active rules and return the extracted year/branch/entry/serial + pass/fail
 * diagnostics. Lets an admin preview a DRAFT rule before saving.
 */
async function handleTest(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = await req.json().catch(() => ({}));
  const samples: string[] = Array.isArray(body.samples) ? body.samples.map(String) : [];
  if (samples.length === 0) {
    return fail("MISSING_FIELDS", "Provide a non-empty `samples` array of roll numbers", 400);
  }
  const results = await Promise.all(
    samples.map(async (roll) => {
      const parsed = await parseRoll(roll);
      // Optional: test against a draft rule supplied in the body (not yet saved).
      let draftMatch: { matched: boolean; rule?: string; derived?: unknown } | null = null;
      if (body.draft_rule && body.draft_rule.pattern_regex) {
        try {
          const re = new RegExp(String(body.draft_rule.pattern_regex));
          const matched = re.test(roll);
          draftMatch = {
            matched,
            rule: "draft",
            derived: matched
              ? { year: parsed.derived.year, branch: parsed.derived.branch, entry_type_code: parsed.derived.entry_type_code }
              : null,
          };
        } catch {
          draftMatch = { matched: false, rule: "draft (invalid regex)" };
        }
      }
      return { roll, valid: parsed.valid, matched_rule: parsed.matched_rule, errors: parsed.errors, derived: parsed.derived, draftMatch };
    })
  );
  return ok({ results });
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/config/roll-formats",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
export const POST = withAdminMutation(handlePost);
export const PATCH = withAdminMutation(handlePatch);
