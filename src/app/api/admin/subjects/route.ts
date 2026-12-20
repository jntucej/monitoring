// src/app/api/admin/subjects/route.ts
// Admin — per-semester subject catalogue (public.academic_courses).
//
//   GET    /api/admin/subjects?branch_code=&regulation_code=&semester_number=&q=&include_inactive=
//   POST   /api/admin/subjects            create or upsert a course
//   PATCH  /api/admin/subjects            edit a course (body.code identifies it)
//   DELETE /api/admin/subjects?code=XYZ   soft-deactivate a course
//
// Reads: withAuthorization(ADMIN). Writes: withAdminMutation
// (authN + role + trusted headers + CSRF + rate limit).
// Every response comes from a live query; unknown filters return [].

import { NextRequest } from "next/server";
import { withAuthorization, logAuditEvent } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

const CODE_RE = /^[A-Z0-9][A-Z0-9_.-]{1,31}$/;

interface Row {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: number;
  credits: string | number;
  is_active: boolean;
}

function lim(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("limit") ?? "200", 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 500) : 200;
}
function off(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function implGet(req: NextRequest, _ctx: Ctx) {
  const sp = req.nextUrl.searchParams;
  const where: string[] = [];
  const params: unknown[] = [];

  const branch = sp.get("branch_code")?.trim();
  if (branch) {
    params.push(branch);
    where.push(`branch_code = $${params.length}`);
  }
  const regulation = sp.get("regulation_code")?.trim();
  if (regulation) {
    params.push(regulation);
    where.push(`regulation_code = $${params.length}`);
  }
  const semesterRaw = sp.get("semester_number")?.trim();
  if (semesterRaw) {
    const semester = Number(semesterRaw);
    if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
      return fail("VALIDATION", "semester_number must be an integer between 1 and 12", 400);
    }
    params.push(semester);
    where.push(`semester_number = $${params.length}`);
  }
  const q = sp.get("q")?.trim();
  if (q) {
    params.push(`%${q.replace(/[%_]/g, (m) => `\\${m}`)}%`);
    where.push(`(code ILIKE $${params.length} OR title ILIKE $${params.length})`);
  }
  if (sp.get("include_inactive") !== "true") {
    where.push(`is_active = TRUE`);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const countRes = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM public.academic_courses ${whereSql}`,
    params,
  );

  const listParams = [...params, lim(req), off(req)];
  const { rows } = await query<Row>(
    `SELECT code, title, branch_code, regulation_code, semester_number,
            credits, is_active
       FROM public.academic_courses
       ${whereSql}
      ORDER BY branch_code, regulation_code, semester_number, code
      LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams,
  );

  return ok({ items: rows, total: countRes.rows[0]?.total ?? rows.length });
}

interface CourseInput {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: number;
  credits: number;
  is_active: boolean;
}

function parseBody(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

function asStr(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

function asNum(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function asBool(v: unknown): boolean | undefined {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "true" || s === "1") return true;
    if (s === "false" || s === "0") return false;
  }
  return undefined;
}

/** Validate a full course shape. Returns either an error string or the clean input. */
async function validateCourse(
  input: Partial<CourseInput>,
): Promise<{ ok: true; value: CourseInput } | { ok: false; message: string }> {
  const code = input.code?.toUpperCase();
  if (!code) return { ok: false, message: "code is required" };
  if (!CODE_RE.test(code)) {
    return { ok: false, message: "code must be 2–32 chars: A-Z, 0-9, underscore, dot, dash" };
  }
  const title = input.title?.trim();
  if (!title) return { ok: false, message: "title is required" };
  if (title.length > 200) return { ok: false, message: "title must be at most 200 characters" };

  const branchCode = input.branch_code?.trim();
  if (!branchCode) return { ok: false, message: "branch_code is required" };
  const regulationCode = input.regulation_code?.trim().toUpperCase();
  if (!regulationCode) return { ok: false, message: "regulation_code is required" };

  const semester = input.semester_number;
  if (semester === undefined || !Number.isInteger(semester) || semester < 1 || semester > 12) {
    return { ok: false, message: "semester_number must be an integer between 1 and 12" };
  }
  const credits = input.credits ?? 3;
  if (!Number.isFinite(credits) || credits < 0 || credits > 30) {
    return { ok: false, message: "credits must be between 0 and 30" };
  }

  const [branchRes, regRes] = await Promise.all([
    query<{ code: string }>(`SELECT code FROM public.academic_branches WHERE code = $1 LIMIT 1`, [branchCode]),
    query<{ code: string }>(`SELECT code FROM public.academic_regulations WHERE code = $1 LIMIT 1`, [regulationCode]),
  ]);
  if (branchRes.rows.length === 0) {
    return { ok: false, message: `Unknown branch_code "${branchCode}"` };
  }
  if (regRes.rows.length === 0) {
    return { ok: false, message: `Unknown regulation_code "${regulationCode}"` };
  }

  return {
    ok: true,
    value: {
      code,
      title,
      branch_code: branchCode,
      regulation_code: regulationCode,
      semester_number: semester,
      credits: Math.round(credits * 10) / 10,
      is_active: input.is_active ?? true,
    },
  };
}

async function implPost(req: NextRequest, { auth }: Ctx) {
  const body = parseBody(await req.json().catch(() => null));
  if (!body) return fail("VALIDATION", "Request body must be a JSON object", 400);

  const candidate: Partial<CourseInput> = {
    code: asStr(body.code ?? body.subject_code),
    title: asStr(body.title ?? body.name ?? body.label),
    branch_code: asStr(body.branch_code ?? body.branchCode),
    regulation_code: asStr(body.regulation_code ?? body.regulationCode),
    semester_number: asNum(body.semester_number ?? body.semesterNumber ?? body.semester),
    credits: asNum(body.credits),
    is_active: asBool(body.is_active ?? body.isActive),
  };
  const validated = await validateCourse(candidate);
  if (!validated.ok) return fail("VALIDATION", validated.message, 400);
  const c = validated.value;

  const { rows } = await query<Row>(
    `INSERT INTO public.academic_courses
       (code, title, branch_code, regulation_code, semester_number, credits, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (code) DO UPDATE SET
       title = EXCLUDED.title,
       branch_code = EXCLUDED.branch_code,
       regulation_code = EXCLUDED.regulation_code,
       semester_number = EXCLUDED.semester_number,
       credits = EXCLUDED.credits,
       is_active = EXCLUDED.is_active
     RETURNING code, title, branch_code, regulation_code, semester_number, credits, is_active`,
    [c.code, c.title, c.branch_code, c.regulation_code, c.semester_number, c.credits, c.is_active],
  );

  await logAuditEvent("SUBJECT_UPSERTED", auth.userId, {
    code: c.code,
    branch_code: c.branch_code,
    regulation_code: c.regulation_code,
    semester_number: c.semester_number,
  }).catch(() => undefined);

  return ok({ subject: rows[0] ?? null }, 201);
}

async function implPatch(req: NextRequest, { auth }: Ctx) {
  const body = parseBody(await req.json().catch(() => null));
  if (!body) return fail("VALIDATION", "Request body must be a JSON object", 400);

  const code = asStr(body.code ?? body.subject_code)?.toUpperCase();
  if (!code) return fail("VALIDATION", "code is required to identify the subject", 400);

  const existingRes = await query<Row>(
    `SELECT code, title, branch_code, regulation_code, semester_number,
            credits, is_active
       FROM public.academic_courses WHERE code = $1 LIMIT 1`,
    [code],
  );
  const existing = existingRes.rows[0];
  if (!existing) return fail("NOT_FOUND", `Subject "${code}" not found`, 404);

  const merged: Partial<CourseInput> = {
    code,
    title: body.title !== undefined ? asStr(body.title) : existing.title,
    branch_code: body.branch_code !== undefined ? asStr(body.branch_code) : existing.branch_code,
    regulation_code:
      body.regulation_code !== undefined ? asStr(body.regulation_code) : existing.regulation_code,
    semester_number:
      body.semester_number !== undefined
        ? asNum(body.semester_number)
        : body.semester !== undefined
          ? asNum(body.semester)
          : existing.semester_number,
    credits: body.credits !== undefined ? asNum(body.credits) : Number(existing.credits),
    is_active:
      body.is_active !== undefined ? asBool(body.is_active) : Boolean(existing.is_active),
  };

  const validated = await validateCourse(merged);
  if (!validated.ok) return fail("VALIDATION", validated.message, 400);
  const c = validated.value;

  const { rows } = await query<Row>(
    `UPDATE public.academic_courses
        SET title = $2,
            branch_code = $3,
            regulation_code = $4,
            semester_number = $5,
            credits = $6,
            is_active = $7
      WHERE code = $1
      RETURNING code, title, branch_code, regulation_code, semester_number, credits, is_active`,
    [c.code, c.title, c.branch_code, c.regulation_code, c.semester_number, c.credits, c.is_active],
  );

  await logAuditEvent("SUBJECT_UPDATED", auth.userId, {
    code: c.code,
    title: c.title,
    branch_code: c.branch_code,
    regulation_code: c.regulation_code,
    semester_number: c.semester_number,
    is_active: c.is_active,
  }).catch(() => undefined);

  return ok({ subject: rows[0] ?? null });
}

async function implDelete(req: NextRequest, { auth }: Ctx) {
  let code = req.nextUrl.searchParams.get("code")?.trim().toUpperCase();
  if (!code) {
    const body = parseBody(await req.json().catch(() => null));
    code = asStr(body?.code ?? body?.subject_code)?.toUpperCase();
  }
  if (!code) return fail("VALIDATION", "code query parameter is required", 400);

  const { rows } = await query<Row>(
    `UPDATE public.academic_courses
        SET is_active = FALSE
      WHERE code = $1
      RETURNING code, title, branch_code, regulation_code, semester_number, credits, is_active`,
    [code],
  );
  if (rows.length === 0) return fail("NOT_FOUND", `Subject "${code}" not found`, 404);

  await logAuditEvent("SUBJECT_DEACTIVATED", auth.userId, { code }).catch(() => undefined);
  return ok({ subject: rows[0] });
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
export const PATCH = withAdminMutation(implPatch);
export const DELETE = withAdminMutation(implDelete);
