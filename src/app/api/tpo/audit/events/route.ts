// /api/tpo/audit/events/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(_req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { rows } = await query<{ id: string; action: string; resource_type: string; resource_id: string; actor_id: string; previous_value: Record<string, unknown> | null; new_value: Record<string, unknown> | null; created_at: string }>(
    `SELECT id, action, resource_type, resource_id, actor_id, previous_value, new_value, created_at::text FROM public.tpo_audit_events ORDER BY created_at DESC LIMIT 200`
  );
  return ok({ events: rows });
}

export const GET = withApiChain(implGet, { route: "/api/tpo/audit/events", auth: "user", requiredRole: ["tpo", "tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-audit", maxRequests: 60, windowMs: 60000 } });
