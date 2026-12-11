import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { parseRoll } from "@/lib/roll-format-rules";

/**
 * POST /api/admin/config/roll-formats/test — dry-run sample roll numbers against
 * the active rules (and optionally a draft rule supplied in the body) and
 * return the extracted year/branch/entry/serial + pass/fail diagnostics. Lets an
 * admin preview a rule before saving it — zero DB writes.
 */
async function handlePost(req: NextRequest, _ctx: { auth: AuthContext }) {
  const body = await req.json().catch(() => ({}));
  const samples: string[] = Array.isArray(body.samples) ? body.samples.map(String) : [];
  if (samples.length === 0) {
    return fail("MISSING_FIELDS", "Provide a non-empty `samples` array of roll numbers", 400);
  }

  const results = await Promise.all(
    samples.map(async (roll) => {
      const parsed = await parseRoll(roll);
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

export const POST = withAdminMutation(handlePost);
