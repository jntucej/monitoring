// src/app/api/principal/policies/route.ts
// GET /api/principal/policies — all versioned policy rows across the four
// real policy domains (routing/governance/retention/spatial).
// Returns the raw PolicyRow[] array expected by useApiResource<PolicyRow[]>.
// Principal only.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { fail } from "@/server/http/response";
import {
  listPolicies,
  type PolicyDomain,
  type PolicyRow,
} from "@/server/services/autonomous/policy-console";

const DOMAINS: PolicyDomain[] = [
  "routing_policies",
  "governance_matrix",
  "retention_policy_rules",
  "spatial_policies",
];

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const groups = await Promise.all(DOMAINS.map((domain) => listPolicies(domain)));
    const rows: PolicyRow[] = groups.flat();
    rows.sort((a, b) => {
      if (a.domain !== b.domain) return a.domain.localeCompare(b.domain);
      if (a.key !== b.key) return a.key.localeCompare(b.key);
      return b.version - a.version;
    });
    return NextResponse.json(rows);
  } catch (err) {
    console.error("principal/policies GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load policies.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
