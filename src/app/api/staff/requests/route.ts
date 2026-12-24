/**
 * src/app/api/staff/requests/route.ts
 * POST /api/staff/requests — create a staff request (exit pass, leave,
 * attendance correction, etc.) with a unique ticket number.
 * GET /api/staff/requests — list the authenticated staff member's requests.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const RequestBody = z.object({
  request_type: z.enum([
    "exit_pass",
    "leave",
    "attendance_correction",
    "workplace_change",
    "duty_clarification",
    "document_submission",
    "permission",
    "assistance",
  ]),
  reason: z.string().min(1).max(2000),
  expected_departure: z.string().datetime().optional().nullable(),
  expected_return: z.string().datetime().optional().nullable(),
  destination: z.string().min(1).max(500).optional().nullable(),
  supporting_document_url: z.string().url().optional().nullable(),
  additional_remarks: z.string().max(2000).optional().nullable(),
});

export const dynamic = "force-dynamic";

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof RequestBody>; requestId: string }) => {
  const { auth, body } = ctx;

  const ticketNumber = `REQ-${new Date().toISOString().slice(2,10).replace(/-/g,"")}-${Math.floor(Math.random()*9000+1000)}`;

  const insertRes = await query<{ id: string }>(
    `INSERT INTO public.staff_requests (
      ticket_number, request_type, staff_id, reason,
      expected_departure, expected_return, destination,
      supporting_document_url, additional_remarks, status,
      current_stage
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
    ) RETURNING id`,
    [
      ticketNumber,
      body.request_type,
      auth.userId,
      body.reason,
      body.expected_departure ?? null,
      body.expected_return ?? null,
      body.destination ?? null,
      body.supporting_document_url ?? null,
      body.additional_remarks ?? null,
      "pending_approval",
      "submitted",
    ]
  );

  // Record the first stage in history
  await query(
    `INSERT INTO public.request_stage_history (
      request_id, stage, actor_id, actor_role, action, reason
    ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      insertRes.rows[0].id,
      "submitted",
      auth.userId,
      auth.role,
      "submitted",
      body.reason,
    ]
  ).catch(() => {});

  return ok({
    id: insertRes.rows[0].id,
    ticket_number: ticketNumber,
    status: "pending_approval",
    created_at: new Date().toISOString(),
  });
}, {
  route: "/api/staff/requests",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_requests", maxRequests: 20 },
  bodySchema: RequestBody,
  csrf: true,
});

const RequestListQuery = z.object({
  status: z.string().optional(),
  request_type: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
});

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const search = Object.fromEntries(req.nextUrl.searchParams.entries());
  const q = RequestListQuery.parse({
    status: search.status ?? undefined,
    request_type: search.request_type ?? undefined,
    limit: search.limit ?? undefined,
    offset: search.offset ?? undefined,
  });

  const conditions: string[] = ["staff_id = $1"];
  const params: (string | number)[] = [auth.userId];
  let paramIndex = 2;

  if (q.status) {
    conditions.push(`status = $${paramIndex}`);
    params.push(q.status);
    paramIndex++;
  }
  if (q.request_type) {
    conditions.push(`request_type = $${paramIndex}`);
    params.push(q.request_type);
    paramIndex++;
  }

  params.push(q.limit, q.offset);

  const rows = await query<{
    id: string;
    ticket_number: string | null;
    request_type: string;
    reason: string;
    status: string;
    expected_departure: string | null;
    expected_return: string | null;
    destination: string | null;
    current_stage: string | null;
    created_at: string;
    updated_at: string;
  }[]>(
    `SELECT id, ticket_number, request_type, reason, status,
            expected_departure, expected_return, destination,
            current_stage, created_at, updated_at
     FROM public.staff_requests
     WHERE ${conditions.join(" AND ")}
     ORDER BY created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    params
  );

  return ok({
    requests: rows.rows,
    count: rows.rows.length,
  });
}, {
  route: "/api/staff/requests",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});
