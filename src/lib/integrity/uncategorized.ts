// src/lib/integrity/uncategorized.ts
// The UNCATEGORIZED side-bucket, as a shared read helper (Phase B).
//
// People whose REQUIRED relationships are still missing (open issues under
// REQUIRED_RELATIONSHIP_RULES) are reported here EXPLICITLY with their
// missing fields — so roster / presence surfaces can show them under an
// "Uncategorized / needs wiring" bucket instead of silently dropping them.
//
// Ruling respected: this helper NEVER mutates the closed roster membership
// predicate (class-roster.ts). It is purely an additive, read-only list.
import { query } from "@/lib/postgres";
import { REQUIRED_RELATIONSHIP_RULES } from "@/lib/integrity/owner";
import type { AuthContext } from "@/lib/authContext";

export const UNCATEGORIZED_RULES: string[] = [...REQUIRED_RELATIONSHIP_RULES];

export interface UncategorizedPerson {
  userId: string;
  name: string | null;
  role: string;
  /** Rule ids of the still-missing required links (1:1 with a relationship). */
  missingFields: string[];
  firstDetected: string | null;
}

const PRIVILEGED = ["admin", "sysadmin", "dean", "principal"];

/**
 * Open required-relationship issues, grouped per person, with the caller's
 * scope applied. Privileged roles see the institution; HODs their
 * department (owner_scope in {uuid, code}); faculty see themselves only.
 */
export async function listUncategorized(opts: {
  auth: AuthContext;
  page?: number;
  limit?: number;
  /** Optional extra owner_scope filter (e.g. a class's department code). */
  ownerScopeIn?: string[];
}): Promise<{ people: UncategorizedPerson[]; total: number; scoped: boolean }> {
  const auth = opts.auth;
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const page = Math.max(opts.page ?? 1, 1);

  const params: unknown[] = [];
  const conds: string[] = [
    `i.rule = ANY(ARRAY[${UNCATEGORIZED_RULES.map((r) => `'${r}'`).join(",")}]::text[])`,
    `i.status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`,
  ];

  if (!PRIVILEGED.includes(auth.role)) {
    if (auth.role === "hod") {
      const c = await query<{ code: string | null }>(
        `SELECT u.department_id::text AS code FROM public.users u WHERE u.id = $1`,
        [auth.userId],
      );
      const mine = [c.rows[0]?.code].filter((x): x is string => Boolean(x));
      if (mine.length === 0) return { people: [], total: 0, scoped: true };
      params.push(...mine);
      const phs = mine.map((_, i) => `$${i + 1}`);
      conds.push(`i.owner_scope = ANY(ARRAY[${phs.join(",")}]::text[])`);
    } else if (auth.role === "faculty") {
      conds.push(`i.entity_id = $1::uuid`);
      params.push(auth.userId);
    } else {
      return { people: [], total: 0, scoped: true };
    }
  }

  if (opts.ownerScopeIn && opts.ownerScopeIn.length > 0) {
    const base = params.length;
    params.push(...opts.ownerScopeIn);
    const phs = opts.ownerScopeIn.map((_, i) => `$${base + i + 1}`);
    conds.push(`i.owner_scope = ANY(ARRAY[${phs.join(",")}]::text[])`);
  }

  const where = conds.join(" AND ");
  params.push(limit, (page - 1) * limit);

  const { rows } = await query<{ user_id: string; name: string | null; role: string; missing_rules: string[]; first_detected: string | null }>(
    `SELECT i.entity_id::text AS user_id, u.name, u.role,
            array_agg(DISTINCT i.rule) AS missing_rules,
            min(i.first_detected_at)::text AS first_detected
       FROM public.integrity_issues i
       JOIN public.users u ON u.id = i.entity_id
      WHERE ${where}
      GROUP BY i.entity_id, u.name, u.role
      ORDER BY min(i.first_detected_at) DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  const totalRes = await query<{ n: number }>(
    `SELECT count(DISTINCT i.entity_id)::int AS n
       FROM public.integrity_issues i
      WHERE ${where}`,
    params.slice(0, params.length - 2),
  );

  return {
    people: rows.map((r) => ({
      userId: r.user_id,
      name: r.name,
      role: r.role,
      missingFields: r.missing_rules,
      firstDetected: r.first_detected,
    })),
    total: totalRes.rows[0]?.n ?? 0,
    scoped: !PRIVILEGED.includes(auth.role),
  };
}
