// POST /api/integrity/issues/[id]/wire — verification-driven wiring.
//
// Writes the missing link (allowlisted per rule) inside withOutboxTransaction
// (domain write + outbox + audit_trail, one ACID commit), re-runs the scoped
// detectors, and reports RESOLVED only when the detector is clean. Never
// click-resolves. Unauthorized roles / out-of-scope holders get 403 and are
// told to forward instead.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { errMsg } from "@/lib/err-msg";
import {
  getIssue,
  assertCanModifyIssue,
  wireIssue,
  wireTargetsForRule,
  type WireTarget,
} from "@/lib/integrity/wire";
import type { AuthContext } from "@/lib/authContext";

interface WireBody {
  target?: unknown;
}

async function implPost(req: NextRequest, auth: AuthContext) {

  // id comes from the URL (route param), NOT the body — no client-supplied ids
  // in the query path.
  const id = decodeURIComponent(req.nextUrl.pathname.split("/").filter(Boolean)[3] ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return fail("VALIDATION_ERROR", "Invalid issue id", 400);
  }

  const issue = await getIssue(id);
  if (!issue) return fail("NOT_FOUND", `No integrity issue '${id}'`, 404);

  try {
    await assertCanModifyIssue(issue, auth);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail(msg.startsWith("FORBIDDEN") ? "FORBIDDEN" : "INTEGRITY_WIRE_ERROR", msg, 403);
  }

  // Parse + validate the target against the rule's allowlist.
  const body = (await req.json().catch(() => null)) as WireBody | null;
  const t = body?.target;
  let target: WireTarget;
  const allowed = wireTargetsForRule(issue.rule);
  if (!t || typeof t !== "object" || typeof (t as WireTarget).kind !== "string") {
    return fail("VALIDATION_ERROR", `? — body.target required. Allowed kinds for ${issue.rule}: [${allowed.join(", ")}]`, 400);
  }
  const raw = t as Record<string, unknown>;
  const kind = raw.kind as string;
  if (!allowed.includes(kind as WireTarget["kind"])) {
    return fail(
      "TARGET_NOT_ALLOWED",
      `Rule ${issue.rule} accepts [${allowed.join(", ")}]; '${kind}' is not one — use /forward with context instead`,
      409,
    );
  }
  switch (kind) {
    case "department":
      target = { kind, code: String(raw.code ?? "") };
      break;
    case "class-enrollment":
      target = { kind, classId: String(raw.classId ?? "") };
      break;
    case "slot-deactivate":
      target = { kind, slotId: String(raw.slotId ?? "") };
      break;
    case "period-create":
      target = {
        kind,
        classId: String(raw.classId ?? ""),
        periodNo: Number(raw.periodNo),
        dayOfWeek: Number(raw.dayOfWeek),
      };
      break;
    default:
      return fail("VALIDATION_ERROR", `Unknown target kind '${kind}'`, 400);
  }

  try {
    const result = await wireIssue(issue, target, auth);
    return ok({
      issue_id: issue.id,
      rule: issue.rule,
      target,
      ...result,
      note: result.resolved
        ? "detector re-run returned clean → issue RESOLVED (verification-driven)."
        : "link written, but a detector still flags this entity — issue stays OPEN (forward or investigate).",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const code = msg.split(":")[0];
    const status = code.startsWith("VALUE_NOT_FOUND") ? 422 : code.startsWith("TARGET_NOT_ALLOWED") ? 409 : 500;
    return fail(code, msg, status);
  }
}

export const POST = withApiChain(
  (req, ctx) => implPost(req, ctx.auth),
  {
    route: "/api/integrity/issues/[id]/wire",
    auth: "user",
    requiredRole: ["student", "faculty", "hod", "dean", "principal", "admin", "sysadmin", "hostel_manager", "deputy_warden"],
    rateLimit: { keyPrefix: "integrity-wire", maxRequests: 30, windowMs: 60_000 },
  },
);
