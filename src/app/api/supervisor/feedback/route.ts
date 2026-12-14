import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const department_id = b?.department_id ? String(b.department_id).trim() : null;
  const ticket_number = b?.ticket_number ? String(b.ticket_number).trim() : null;
  const subject = String(b?.subject ?? "").trim();
  const message = String(b?.message ?? "").trim();
  if (!subject || !message) return ok({ ok: false, error: "subject and message required" }, 400);

  await query(
    `INSERT INTO public.supervisor_department_feedback (supervisor_id, department_id, ticket_number, subject, message)
     VALUES ($1, $2, $3, $4, $5)`,
    [auth.userId, department_id, ticket_number, subject, message]
  );

  return ok({ ok: true });
}

async function handleGet() {
  const { rows } = await query(
    `SELECT f.id, f.subject, f.message, f.created_at,
            f.department_id, f.ticket_number,
            u.name AS supervisor_name
       FROM public.supervisor_department_feedback f
       LEFT JOIN public.users u ON u.id = f.supervisor_id
      ORDER BY f.created_at DESC
      LIMIT 100`
  );
  return ok({ feedback: rows });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["supervisor", "admin", "sysadmin", "principal"] });
export const POST = withMutationGuard(handlePost, { requiredRole: ["supervisor", "admin", "sysadmin"] });
