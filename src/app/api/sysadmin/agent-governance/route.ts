// /api/sysadmin/agent-governance
// Phase F §9: administrative ON/OFF management for the agent capability
// governance system. HIERARCHICAL VIEW (Agent Control → Capability → Role
// Policy → Individual Exceptions), not a 216-checkbox screen.
//
// Gated by the /api/sysadmin/* framework default (admin + sysadmin) via
// withAuthorization. Identity for every mutation comes from the verified
// auth context — NEVER from the request body.
//
// POST actions:
//   - { action: "set-enforced", enforced: boolean, reason }   (Level 1 control)
//   - { action: "transition", capabilityId, to, reason }     (validated lifecycle transition)
//   - { action: "restrict", userId, capabilityId?, reason }  (individual restriction)
//   - { action: "exception", userId, capabilityId, until, reason } (bounded exception)
//
// The individual-policy write targets (agent_individual_restrictions /
// agent_individual_exceptions) are created by migration 20290102 (authored,
// not executed). Until it is applied, those actions degrade to a 503
// GOVERNANCE_STORE_UNAVAILABLE rather than failing silently.

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import {
  getGovernanceConfig,
  transitionCapabilityState,
  setEnforced,
  type LifecycleState,
} from "@/lib/agent/governance-config";
import { buildCapabilityRecords, LIFECYCLE_STATES } from "@/lib/agent/capability-registry";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";

const RECORDS = buildCapabilityRecords(AGENT_TOOL_IDENTITIES as string[]);

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const cfg = getGovernanceConfig();
  const stateCounts = {} as Record<string, number>;
  for (const s of LIFECYCLE_STATES) stateCounts[s] = 0;
  for (const record of RECORDS) {
    const state = (cfg.capabilityStates.get(record.id) ?? "review_required") as LifecycleState;
    stateCounts[state] = (stateCounts[state] ?? 0) + 1;
  }

  // Per-capability view (compact; 216 rows is bounded and intentional).
  const capabilities = RECORDS.map((r) => ({
    id: r.id,
    domain: r.domain,
    risk: r.risk,
    state: (cfg.capabilityStates.get(r.id) ?? "review_required") as string,
    recommendation: r.recommendation,
    scope: r.scope,
    approvalRequired: r.approvalRequired,
    stepUpRequired: r.stepUpRequired,
  }));

  let individual: { restrictions: number; exceptions: number } | null = null;
  try {
    const [resRows, exRows] = await Promise.all([
      query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM public.agent_individual_restrictions`),
      query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM public.agent_individual_exceptions`),
    ]);
    individual = { restrictions: resRows.rows[0]?.n ?? 0, exceptions: exRows.rows[0]?.n ?? 0 };
  } catch {
    individual = null; // store not yet migrated
  }

  return NextResponse.json({
    enforcement: {
      active: cfg.enforced,
      note: cfg.enforced
        ? "Gateway executes ONLY capabilities in governance state 'enabled'."
        : "Compat mode: gateway preserves Phase E behavior; governance is not yet activated.",
      lastChangedBy: cfg.lastChangedBy ?? null,
      lastChangedAt: cfg.lastChangedAt ?? null,
      lastChangeReason: cfg.lastChangeReason ?? null,
    },
    stateCounts,
    totalCapabilities: RECORDS.length,
    enabledCount: stateCounts["enabled"] ?? 0,
    // Admin-facing summary: what is SAFE to approve (spec deliverable).
    recommendationCounts: {
      safe_to_approve: RECORDS.filter((r) => r.recommendation === "safe_to_approve").length,
      needs_explicit_approval: RECORDS.filter((r) => r.recommendation === "needs_explicit_approval").length,
      keep_gated: RECORDS.filter((r) => r.recommendation === "keep_gated").length,
      keep_disabled: RECORDS.filter((r) => r.recommendation === "keep_disabled").length,
    },
    individual: individual ?? { unavailable: "agent_individual_* tables not yet migrated" },
    capabilities,
  });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  // auth is the verified identity from withAuthorization — the ONLY identity
  // source. The request body must never supply userId/role for authorization.
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : null;
  const reason = typeof body.reason === "string" && body.reason ? body.reason : "no reason given";

  if (action === "set-enforced") {
    if (typeof body.enforced !== "boolean") {
      return NextResponse.json({ ok: false, error: "enforced must be a boolean" }, { status: 400 });
    }
    setEnforced(body.enforced, { by: auth.userId, reason });
    return NextResponse.json({ ok: true, action, enforced: body.enforced, by: auth.userId, reason });
  }

  if (action === "transition") {
    if (typeof body.capabilityId !== "string" || typeof body.to !== "string") {
      return NextResponse.json({ ok: false, error: "capabilityId and to are required" }, { status: 400 });
    }
    const result = transitionCapabilityState(body.capabilityId, body.to, { by: auth.userId, reason });
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error, from: result.from, to: result.to }, { status: 409 });
    }
    return NextResponse.json({ ...result, ok: true, by: auth.userId, reason });
  }

  if (action === "restrict" || action === "exception") {
    // Requires the individual-policy store (migration 20290102).
    const userId = typeof body.userId === "string" ? body.userId : null;
    const capabilityId = typeof body.capabilityId === "string" ? body.capabilityId : null;
    if (!userId || (action === "exception" && (!capabilityId || typeof body.until !== "string"))) {
      return NextResponse.json({ ok: false, error: "userId (and capabilityId + until for exceptions) are required" }, { status: 400 });
    }
    try {
      if (action === "restrict") {
        await query(
          `INSERT INTO public.agent_individual_restrictions (user_id, capability_id, reason, authorized_by, created_at)
           VALUES ($1::uuid, $2, $3, $4::uuid, now())`,
          [userId, capabilityId, reason, auth.userId],
        );
      } else {
        await query(
          `INSERT INTO public.agent_individual_exceptions (user_id, capability_id, expires_at, authorized_by, reason, created_at)
           VALUES ($1::uuid, $2, $3::timestamptz, $4::uuid, $5, now())`,
          [userId, capabilityId, body.until, auth.userId, reason],
        );
      }
      return NextResponse.json({ ok: true, action, userId, by: auth.userId, reason });
    } catch (err) {
      log.error({ msg: "agent-governance: individual policy write failed", err: err instanceof Error ? { name: err.name, message: err.message } : String(err) });
      return NextResponse.json(
        { ok: false, error: "GOVERNANCE_STORE_UNAVAILABLE", detail: "agent_individual_* tables are not yet migrated" },
        { status: 503 },
      );
    }
  }

  return NextResponse.json({ ok: false, error: `unknown action '${action}'` }, { status: 400 });
}

export const GET = withAuthorization(handleGet);
export const POST = withMutationGuard(handlePost, { requiredRole: ["admin", "sysadmin"] });
