// /api/question-pool
// GET  — list pool questions (?subjectCode= & active=true).
// POST — upsert one pool question { subjectCode, question, marks }.
//        Returns the id so a deal-out can reference it.
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

const CAN_WRITE = ["faculty", "subject_faculty", "hod", "admin", "sysadmin", "principal"];

async function handleGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const sp = req.nextUrl.searchParams;
  const subjectCode = sp.get("subjectCode") ?? undefined;
  const activeOnly = sp.get("active") === "true";
  const params: unknown[] = [];
  let where = "1=1";
  if (subjectCode) { params.push(subjectCode); where += ` AND subject_code = $${params.length}`; }
  if (activeOnly) where += " AND active";
  const { rows } = await query(
    `SELECT id::text, subject_code, question, marks, active
       FROM public.question_pool WHERE ${where}
      ORDER BY subject_code, created_at ASC`,
    params,
  );
  return ok({ questions: rows, count: rows.length });
}

async function handlePost(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  if (!CAN_WRITE.includes(auth.role)) {
    return fail("FORBIDDEN", "Only faculty/authority can manage the question pool", 403);
  }
  const body = (await req.json().catch(() => ({}))) as {
    subjectCode?: string;
    question?: string;
    marks?: number;
    active?: boolean;
  };
  if (!body.subjectCode || !body.question || !String(body.question).trim()) {
    return fail("VALIDATION_ERROR", "subjectCode and question are required", 400);
  }
  const marks = Number(body.marks ?? 0);
  const active = body.active ?? true;
  const inserted = await query<{ id: string }>(
    `INSERT INTO public.question_pool (subject_code, question, marks, active)
     VALUES ($1, $2, $3, $4)
     RETURNING id::text`,
    [body.subjectCode, String(body.question).trim().slice(0, 2000), marks, active],
  );
  await addAudit({
    action: "QUESTION_POOL_UPSERT",
    userId: auth.userId,
    role: auth.role,
    details: { questionId: inserted.rows[0]?.id, subjectCode: body.subjectCode, marks, active },
  });
  return ok({ questionId: inserted.rows[0]?.id, upserted: true }, 201);
}

export const GET = withApiChain(handleGet, {
  route: "/api/question-pool",
  auth: "user",
  rateLimit: { keyPrefix: "question_pool_read", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/question-pool",
  auth: "user",
  csrf: true,
  rateLimit: { keyPrefix: "question_pool_write", maxRequests: 60, windowMs: 60_000 },
});
