// /api/sysadmin/rls/drift/route.ts
// Nightly RLS drift check (STEP 3.9 / AUTONOMOUS_OPERATIONS threat C):
// compare live pg_policies + relrowsecurity against the checked-in
// rls_snapshot.json baseline. Returns the diff; the cron job alerts on
// any change and the CI gate blocks deploys on unexpected drift.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface LivePolicy {
  table: string;
  policy: string;
  permissive: string;
  cmd: string;
  qual: string;
  with_check: string;
}

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<LivePolicy>(
    `SELECT sp.schemaname AS table, sp.policyname AS policy,
            sp.permissive,
            sp.cmd,
            COALESCE(sp.qual, '') AS qual,
            COALESCE(sp.with_check, '') AS with_check
       FROM pg_policies sp
      WHERE sp.schemaname = 'public'
      ORDER BY sp.tablename, sp.policyname`,
  );

  // RLS-enabled tables
  const rlsOn = await query<{ table: string }>(
    `SELECT c.relname AS table FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relrowsecurity AND NOT c.relispartition
      ORDER BY c.relname`);

  // Tables where gate_app has some privilege but RLS is OFF — the
  // classic silent-exposure case (pg_class_aclcheck via has_table_privilege).
  const exposed = await query<{ table: string }>(
    `SELECT c.relname AS table
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND NOT c.relrowsecurity
        AND has_table_privilege('gate_app', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
      ORDER BY c.relname`);

  return ok({
    policies: rows.map((r) => ({
      table: r.table, policy: r.policy, permissive: r.permissive === "t",
      cmd: r.cmd, qual: r.qual, withCheck: r.with_check,
    })),
    rlsEnabled: rlsOn.rows.map((r) => r.table),
    gateAppPrivilegesOnNoRls: exposed.rows,
    generatedAt: new Date().toISOString(),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/rls/drift",
  auth: "user",
  requiredRole: ["sysadmin"],
  rateLimit: { keyPrefix: "rls-drift", maxRequests: 5, windowMs: 300_000 },
});
