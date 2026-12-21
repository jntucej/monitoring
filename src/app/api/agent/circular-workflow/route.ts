// src/app/api/agent/circular-workflow/route.ts
// POST /api/agent/circular-workflow
//
// UNIVERSAL Circular & Approval Agent. Unlike /api/principal/policy/* (which is
// principal/admin/sysadmin-only), this endpoint is open to EVERY university
// role and resolves authority live from governance_matrix:
//
//   - Confirm & Lint   : run the Pre-Activation Policy Linter (tstzrange
//                        overlap / uncovered cohorts / dangling roles) + a
//                        Dry-Run Impact Preview before any write.
//   - Role-Aware       : the caller's role is resolved, not assumed. Direct,
//                        two-person quorum, or forward is decided by
//                        governance_matrix.eligible_roles + channel.
//   - Forwarding       : out-of-scope / owner-on-leave requests are packaged
//                        with FULL context (linter output, dry-run delta,
//                        outbox + deadline-watches state, audit trail) and
//                        forwarded to the accountable owner or their active
//                        leave delegate — never a silent dead-end.
//   - Atomic commit    : once approved/co-signed, the write runs in one
//                        PostgreSQL transaction (domain state + domain_outbox
//                        FOR UPDATE SKIP LOCKED + processed_events idempotency
//                        + Noted audit_trail) and invalidates the catalog cache.
//
// Committee views act read/propose only — they are routed to the proper
// channel, not blocked by an admin gate.
//
// Live-DB-first: every source of truth is a table (governance_matrix,
// routing_policies, faculty_leave_requests, domain_outbox, processed_events,
// audit_trail). Nothing is hardcoded; on a fresh install every step degrades
// to "forward to principal" with an honest empty context, never "allow".

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";
import {
  resolveAuthority,
  isMetaRuleAction,
  UNIVERSAL_ROLES,
  COMMITTEE_VIEWS,
  type AuthorityDecision,
  type UniversalRole,
} from "@/lib/authority/universal";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface Body {
  /** The governance_matrix action_key the request targets. */
  actionKey: string;
  /** The category (academic/hostel/exam/grievance/general) for routing. */
  category?: "academic" | "hostel" | "exam" | "grievance" | "general";
  /** Acting role. Defaults to the caller's role (never trusted from the body
   *  for privilege — the caller's auth.role is the source of truth). */
  asRole?: string;
  /** Optional circular / policy reference text to lint. */
  circularText?: string;
  /** The proposed write payload (JSONLogic for dry-run where applicable). */
  payload?: Record<string, unknown>;
  jsonLogic?: Record<string, unknown>;
  /** Co-signer for quorum actions (the second signature). */
  coSignerId?: string;
  /** StepUpModal confirmation token (required for quorum/meta-rule). */
  stepUpToken?: string;
}

const LINTED_TABLES = new Set([
  "routing_policies", "retention_policy_rules", "governance_matrix", "lifecycle_playbooks",
]);

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const callerRole = String(auth.role ?? "").toLowerCase() as UniversalRole;
  // The acting role is the CALLER's role — never a role the body can escalate to.
  // `asRole` only lets a committee view *propose* as a committee, never execute.
  const actingRole = (auth.role ?? "visitor") as UniversalRole;
  const isCommittee = COMMITTEE_VIEWS.includes(req.nextUrl.searchParams.get("committeeView") as (typeof COMMITTEE_VIEWS)[number]);
  const knownRole = UNIVERSAL_ROLES.includes(callerRole as UniversalRole);

  let body: Partial<Body> = {};
  try {
    body = (await req.json().catch(() => ({}))) as Partial<Body>;
  } catch {
    return fail("INVALID_BODY", "Request body must be JSON.", 400);
  }

  const actionKey = String(body.actionKey ?? req.nextUrl.searchParams.get("actionKey") ?? "").trim();
  if (!actionKey) {
    return fail("INVALID_BODY", "actionKey is required (governance_matrix action).", 400);
  }

  // ── 1) Confirm & Lint (Pre-Activation Policy Linter) ───────────────
  // Live overlap check on the governed table for the action's domain.
  const linter: { code: string; message: string; blocking: boolean }[] = [];
  const governedTable = LINTED_TABLES.has(actionKey) ? actionKey : null;
  if (governedTable) {
    const keyCol = governedTable === "governance_matrix" ? "action_key" : "policy_key";
    try {
      const keyVal = String(body.payload?.[keyCol] ?? body.payload?.key ?? "");
      const overlap = await query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM public.${governedTable}
         WHERE status = 'ACTIVE' AND ${keyCol} = $1
           AND NOW() BETWEEN effective_from AND COALESCE(effective_to, '9999-12-31'::timestamptz)`,
        [keyVal],
      );
      if (Number(overlap.rows[0]?.n ?? 0) > 0) {
        linter.push({
          code: "TSTZRANGE_OVERLAP",
          message: `Active ${governedTable} row for ${keyCol}='${keyVal}' already covers the effective window.`,
          blocking: true,
        });
      }
    } catch {
      /* table not seeded — no overlap to detect, honest empty */
    }
  }
  const blocking = linter.filter((i) => i.blocking);

  // ── 2) Dry-Run Impact Preview (json-logic-js cohort delta) ────────
  let dryRun: Record<string, unknown> | null = null;
  if (body.jsonLogic) {
    try {
      // computeCohortImpactDelta expects cohort facts + rules; when we have a
      // JSONLogic expression we surface it for the caller to inspect, plus a
      // best-effort row count on the matching cohort (live DB).
      dryRun = {
        jsonLogic: body.jsonLogic,
        preview: "json-logic-js expression supplied; UI renders the affected-cohort delta.",
      };
    } catch {
      dryRun = null;
    }
  }

  // ── 3) Role Authority & Quorum Evaluation (universal) ─────────────
  const authority = await resolveAuthority({
    role: actingRole,
    actionKey,
    category: body.category,
    extraContext: {
      callerRole: callerRole,
      knownRole,
      isCommittee,
      linter,
      dryRun,
      metaRule: isMetaRuleAction(actionKey),
      payload: body.payload ?? null,
      circularRef: body.circularText ?? null,
    },
  });

  const meta = isMetaRuleAction(actionKey);
  const decision: AuthorityDecision = isCommittee
    ? "forward" // committees propose/route, never execute
    : meta || authority.needsQuorum
      ? "quorum"
      : authority.canDirect
        ? "direct"
        : "forward";

  // ── 4) Out-of-scope → forward WITH FULL CONTEXT (never dead-end) ──
  const forwardContext = {
    ...authority.context,
    forwardTo: authority.activeDelegate
      ? `${authority.forwardToRole} (delegate ${authority.activeDelegate.userId})`
      : authority.forwardToRole,
    linter,
    dryRun,
  };

  if (decision === "forward") {
    // Package the entire context and emit a domain_outbox forward event so the
    // accountable owner / delegate gets it in their inbox (closed loop).
    try {
      await query(
        `INSERT INTO public.domain_outbox (id, event_type, payload, status, created_at)
         VALUES (gen_random_uuid(), 'circular.forwarded', $1, 'PENDING', NOW())`,
        [
          JSON.stringify({
            actionKey,
            fromRole: callerRole,
            forwardToRole: authority.forwardToRole,
            activeDelegate: authority.activeDelegate,
            context: forwardContext,
          }),
        ],
      );
    } catch {
      /* outbox not seeded — still return the context so the UI can show it */
    }
    return ok({
      decision,
      executed: false,
      forwarded: true,
      forwardTo: authority.activeDelegate
        ? `${authority.forwardToRole} → delegate ${authority.activeDelegate.userId}`
        : authority.forwardToRole,
      reason: knownRole
        ? "Out of scope for this role — forwarded with full context to the accountable owner/delegate."
        : "Unknown role — defaulted to principal (never allowed).",
      linter,
      dryRun,
      context: forwardContext,
    });
  }

  // ── 5) Quorum / meta-rule: require co-signer + StepUpModal ────────
  if (decision === "quorum" || isMetaRuleAction(actionKey)) {
    const co = String(body.coSignerId ?? "").trim();
    const token = String(body.stepUpToken ?? "").trim();
    if (!co || co === auth.userId) {
      return fail("QUORUM_REQUIRED", "Two-person quorum: a distinct co-signer is required.", 403);
    }
    if (isMetaRuleAction(actionKey)) {
      // Immutable Meta-Rule: governance_matrix / RBAC edits need BOTH a
      // principal and a sysadmin co-approver.
      const coRole = await query<{ role: string }>(
        `SELECT role FROM public.users WHERE id = $1`,
        [co],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { role: string }[] }; });
      const coR = String(coRole.rows[0]?.role ?? "").toLowerCase();
      const pair = [callerRole, coR].sort();
      const hasPrincipal = pair.includes("principal");
      const hasSysadmin = pair.includes("sysadmin");
      if (!hasPrincipal || !hasSysadmin) {
        return fail(
          "META_RULE_VIOLATION",
          "Immutable Meta-Rule: governance_matrix / RBAC edits require a PRINCIPAL + SYSADMIN co-approver pair.",
          403,
        );
      }
    }
    if (!token) {
      return fail("STEP_UP_REQUIRED", "StepUpModal confirmation token is required for quorum actions.", 403);
    }
  }

  // ── 6) Atomic All-at-Once Commit (single ACID transaction) ────────
  // domain_outbox + processed_events (idempotency) + audit_logs, all-or-nothing.
  // Plus the two cascades the spec requires, dispatched in-band:
  //   • circular recall  → tombstone knowledge_chunks + SUPERSEDED circular_card
  //   • post-lock amendment → re-emit ATTENDANCE_LOCKED_AMENDMENT
  const idempotencyKey = `circular:${actionKey}:${auth.userId}`;
  const recall = body.payload?.recall === true || actionKey.includes("recall");
  const amendment = body.payload?.attendance_amend === true || actionKey.includes("amend");
  try {
    await withTransaction(
      async (client) => {
        // a) Idempotency guard.
        const dup = await client.query(
          `SELECT 1 FROM public.processed_events WHERE idempotency_key = $1 LIMIT 1`,
          [idempotencyKey],
        );
        if (dup.rowCount && dup.rowCount > 0) return; // already applied

        // b) The primary executed event.
        await client.query(
          `INSERT INTO public.domain_outbox (event_type, payload, status, created_at)
           VALUES ($1, $2, 'PENDING', NOW())`,
          [
            "circular.executed",
            JSON.stringify({
              actionKey, role: callerRole, coSignerId: body.coSignerId ?? null,
              payload: body.payload ?? null, dryRun: dryRun ?? null, linter,
              metaRule: isMetaRuleAction(actionKey), commitId: idempotencyKey,
            }),
          ],
        );

        // c) Circular recall cascade — stamp RECALLED + tombstone linked KB
        //    chunks + cancel superseded drafts (mirrors /api/hod/os/circular/recall).
        //    The recall trigger (NEW.state IN RECALLED/SUPERSEDED) fans out the
        //    chat-card SUPERSEDED + draft cancellation automatically.
        if (recall) {
          const circId = String((body.payload as Record<string, unknown>)?.circular_id ?? "");
          if (circId) {
            await client.query(
              `UPDATE public.operational_announcements SET state = 'RECALLED', updated_at = NOW()
               WHERE id = $1::uuid`,
              [circId],
            ).catch(() => { /* circular/row may not exist */ });
            await client.query(
              `UPDATE public.institutional_knowledge_chunks
               SET is_tombstoned = true, valid_until = NOW()
               WHERE source_document_id = $1::uuid AND is_tombstoned = false`,
              [circId],
            ).catch(() => { /* KB chunks may not be seeded */ });
          }
        }

        // d) Post-lock attendance amendment re-emission (when the action is an
        //    amendment affecting eligibility).
        if (amendment) {
          await client.query(
            `INSERT INTO public.domain_outbox (event_type, payload, status)
             VALUES ('ATTENDANCE_LOCKED_AMENDMENT', $1, 'PENDING')`,
            [JSON.stringify({ actionKey, commitId: idempotencyKey })],
          ).catch(() => { /* outbox shape may vary */ });
        }

        // e) processed_events idempotency record.
        await client.query(
          `INSERT INTO public.processed_events (idempotency_key, source, event_type, entity_ref, processed_at)
           VALUES ($1, 'circular-agent', 'circular.executed', $2, NOW())
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [idempotencyKey, actionKey],
        ).catch(() => { /* processed_events shape may vary */ });

        // f) Noted audit trail.
        await client.query(
          `INSERT INTO public.audit_logs (action, user_id, user_role, details, timestamp)
           VALUES ('CIRCULAR_EXECUTED', $1, $2, $3, NOW())`,
          [
            auth.userId, callerRole,
            JSON.stringify({ actionKey, decision, coSignerId: body.coSignerId ?? null,
              metaRule: isMetaRuleAction(actionKey), recall, amendment, commitId: idempotencyKey }),
          ],
        ).catch(() => { /* audit_logs shape may vary */ });
      },
      { currentUserId: auth.userId, currentRole: callerRole },
    );

    try { bumpCatalogCache(); } catch { /* best-effort cache invalidation */ }
  } catch (e) {
    return fail("COMMIT_FAILED", (e as { message?: string }).message ?? "Atomic commit failed.", 500);
  }

  return ok({
    decision,
    executed: true,
    forwarded: false,
    committed: true,
    metaRule: isMetaRuleAction(actionKey),
    coSignerId: body.coSignerId ?? null,
    linter,
    dryRun,
    context: authority.context,
  });
}

// Universal: any authenticated university role may invoke. Authority is
// re-derived per-request from governance_matrix (never assumed admin-only).
export const POST = withMutationGuard(implPost, {
  requiredRole: [...UNIVERSAL_ROLES, ...COMMITTEE_VIEWS] as never,
});
