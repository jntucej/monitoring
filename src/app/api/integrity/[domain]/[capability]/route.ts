// /api/integrity/[domain]/[capability] — domain-based integration & integrity
// workbench APIs (CEJOS Phase B).
//
// One registry-driven dynamic route instead of 10 hand-written endpoint
// trees: /api/integrity/faculty/summary, /api/integrity/students/issues,
// /api/integrity/timetables/verify, … The domain registry (domains.ts)
// decides what applies; shared capability handlers do the work.
//
// Capability matrix:
//   GET  summary | records | issues | owners | details?record=… | history?record=…
//   POST scan | reconcile | verify?record=…
//
// Authorization: withApiChain superset role gate + per-domain workbenchRoles
// check (a notification/role grant never widens data access — spec §8).
//
// Domain + capability are parsed from the pathname (withApiChain does not
// forward Next route params, and the URL is the source of truth).
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { errMsg } from "@/lib/err-msg";
import type { AuthContext } from "@/lib/authContext";
import { getDomain, DOMAIN_IDS, type DomainDefinition } from "@/lib/integrity/domains";
import type { Role } from "@/lib/roles";
import {
  CAPABILITIES,
  type Capability,
  type DomainQuery,
  domainSummary,
  domainRecords,
  domainIssues,
  domainOwners,
  domainDetails,
  domainHistory,
  domainVerify,
  domainScan,
  domainTables,
} from "@/lib/integrity/domain-capabilities";

const SUPERSET_ROLES: Role[] = [
  "student",
  "faculty",
  "hod",
  "dean",
  "principal",
  "admin",
  "sysadmin",
  "hostel_manager",
  "deputy_warden",
];

interface Resolved {
  domain?: DomainDefinition;
  capability?: Capability;
  q?: DomainQuery;
  error?: Response;
}

function parseSegments(req: NextRequest): { domainParam: string; capParam: string } {
  const segs = req.nextUrl.pathname.split("/").filter(Boolean);
  // /api/integrity/<domain>/<capability>
  return { domainParam: segs[2] ?? "", capParam: segs[3] ?? "" };
}

async function resolveContext(req: NextRequest, auth: AuthContext): Promise<Resolved> {
  const { domainParam, capParam } = parseSegments(req);
  const domain = getDomain(domainParam);
  if (!domain) {
    return {
      error: fail(
        "UNKNOWN_DOMAIN",
        `Unknown integrity domain '${domainParam}'. Known: ${DOMAIN_IDS.join(", ")}`,
        404,
      ),
    };
  }
  const capability = capParam as Capability;
  if (!CAPABILITIES.includes(capability)) {
    return {
      error: fail(
        "UNKNOWN_CAPABILITY",
        `Unknown capability '${capParam}'. Known: ${CAPABILITIES.join(", ")}`,
        404,
      ),
    };
  }
  if (!domain.workbenchRoles.includes(auth.role)) {
    return {
      error: fail(
        "FORBIDDEN",
        `Role '${auth.role}' cannot open the ${domain.label} workbench (allowed: ${domain.workbenchRoles.join(", ")})`,
        403,
      ),
    };
  }
  const sp = req.nextUrl.searchParams;
  const num = (v: string | null): number | undefined =>
    v !== null && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : undefined;
  const q: DomainQuery = {
    page: num(sp.get("page")),
    limit: num(sp.get("limit")),
    q: sp.get("q") ?? undefined,
    status: sp.get("status") ?? undefined,
    record: sp.get("record") ?? undefined,
    include: sp.get("include") ?? undefined,
  };
  return { domain, capability, q };
}

async function dispatch(req: NextRequest, ctx: Resolved, auth: AuthContext): Promise<Response> {
  if (ctx.error) return ctx.error;
  const { domain, capability, q } = ctx;
  switch (capability) {
    case "summary":
      return ok(await domainSummary(domain!, auth));
    case "records":
      return ok(await domainRecords(domain!, q!, auth));
    case "issues":
      return ok(await domainIssues(domain!, q!, auth));
    case "owners":
      return ok(await domainOwners(domain!, auth));
    case "details": {
      if (!q?.record) return fail("VALIDATION_ERROR", "?record=<id> is required for details", 400);
      return ok(await domainDetails(domain!, q.record, q, auth));
    }
    case "history":
      return ok(await domainHistory(domain!, q!, auth));
    case "tables":
      return ok(await domainTables(domain!, auth));
    case "verify": {
      if (!q?.record) return fail("VALIDATION_ERROR", "?record=<id> is required for verify", 400);
      return ok(await domainVerify(domain!, q.record));
    }
    case "scan":
    case "reconcile":
      // Ledger-only writes (detect → persist → route → verify-resolve).
      // Shared with the hourly cron + DB-trigger consumer.
      return ok(await domainScan(domain!, auth));
    default:
      return fail("UNKNOWN_CAPABILITY", "unreachable", 404);
  }
}

async function implGet(req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const resolved = await resolveContext(req, ctx.auth);
  if (resolved.error) return resolved.error;
  if (
    resolved.capability === "scan" ||
    resolved.capability === "reconcile" ||
    resolved.capability === "verify"
  ) {
    return fail("METHOD_NOT_ALLOWED", "Use POST for scan/reconcile/verify", 405);
  }
  try {
    return await dispatch(req, resolved, ctx.auth);
  } catch (e) {
    return fail("INTEGRITY_DOMAIN_ERROR", errMsg(e), 500);
  }
}

async function implPost(req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const resolved = await resolveContext(req, ctx.auth);
  if (resolved.error) return resolved.error;
  if (
    resolved.capability !== "scan" &&
    resolved.capability !== "reconcile" &&
    resolved.capability !== "verify"
  ) {
    return fail("METHOD_NOT_ALLOWED", "Use GET for read capabilities", 405);
  }
  try {
    return await dispatch(req, resolved, ctx.auth);
  } catch (e) {
    return fail("INTEGRITY_DOMAIN_ERROR", errMsg(e), 500);
  }
}

export const GET = withApiChain(
  (req, ctx) => implGet(req, ctx),
  {
    route: "/api/integrity/[domain]/[capability]",
    auth: "user",
    requiredRole: SUPERSET_ROLES,
    rateLimit: { keyPrefix: "integrity-domain", maxRequests: 120, windowMs: 60_000 },
  },
);

export const POST = withApiChain(
  (req, ctx) => implPost(req, ctx),
  {
    route: "/api/integrity/[domain]/[capability]",
    auth: "user",
    requiredRole: SUPERSET_ROLES,
    rateLimit: { keyPrefix: "integrity-domain-write", maxRequests: 20, windowMs: 60_000 },
  },
);
