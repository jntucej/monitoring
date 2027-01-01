// src/app/api/admin/academic-config/bulk/commit/route.ts
// POST /api/admin/academic-config/bulk/commit
//
// Transactional commit for the unified academic configuration JSON import.
// Re-runs validation server-side before writing (never trusts the client's
// preview). By default the whole batch is refused if any item has errors;
// pass `skipInvalid: true` to commit only the valid items.
//
// On success: upserts academic_regulations (+ policy rules + branch bindings),
// academic_courses, and faculty_assignments in one transaction, records an
// audit event, and flushes the catalog cache.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { log } from "@/lib/log";
import {
  commitAcademicConfig,
  type ImportMode,
} from "@/server/services/academic-config-import";

const MODES: ImportMode[] = ["all", "regulations", "courses", "assignments"];
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function resolveMode(candidate: unknown, fallback: string | null): ImportMode {
  const raw = typeof candidate === "string" ? candidate : fallback ?? "all";
  return (MODES as string[]).includes(raw) ? (raw as ImportMode) : "all";
}

interface ParsedBulkBody {
  payload: unknown;
  mode: ImportMode;
  skipInvalid: boolean;
}

function parseBulkBody(body: unknown, queryMode: string | null): ParsedBulkBody | null {
  if (body === null || body === undefined) return null;

  if (Array.isArray(body)) {
    return { payload: body, mode: resolveMode(null, queryMode), skipInvalid: false };
  }
  if (typeof body !== "object") return null;

  const obj = body as Record<string, unknown>;
  const envelopeKeys = ["payload", "json", "data", "content"] as const;
  const envelopeKey = envelopeKeys.find((k) => k in obj);
  if (envelopeKey) {
    let payload: unknown = obj[envelopeKey];
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        return null;
      }
    }
    return {
      payload,
      mode: resolveMode(obj.mode, queryMode),
      skipInvalid: obj.skipInvalid === true,
    };
  }

  if ("mode" in obj || "skipInvalid" in obj) {
    const { mode, skipInvalid, ...rest } = obj;
    return {
      payload: rest,
      mode: resolveMode(mode, queryMode),
      skipInvalid: skipInvalid === true,
    };
  }
  return { payload: body, mode: resolveMode(null, queryMode), skipInvalid: false };
}

export const POST = withApiChain(
  async (req: NextRequest, { auth }) => {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return fail("PAYLOAD_TOO_LARGE", "JSON payload exceeds 2 MB limit", 413);
    }

    const raw = await req.json().catch(() => null);
    const parsed = parseBulkBody(raw, req.nextUrl.searchParams.get("mode"));
    if (!parsed) {
      return fail(
        "VALIDATION",
        "Request body must be a JSON config object/array or { payload, mode, skipInvalid }",
        400,
      );
    }
    if (parsed.payload === null || parsed.payload === undefined) {
      return fail("VALIDATION", "payload is required", 400);
    }

    let result;
    try {
      result = await commitAcademicConfig(parsed.payload, parsed.mode, auth, {
        skipInvalid: parsed.skipInvalid,
      });
    } catch (err) {
      // Schema-drift / unexpected null in the live DB — degrade to a clean 500
      // rather than an unhandled TypeError stack trace.
      log.error({ msg: "academic_config.commit_unhandled", err: String(err) });
      return fail(
        "INTERNAL_ERROR",
        "Academic config commit failed on this host's schema",
        500,
      );
    }

    if (!result.committed) {
      if (result.reason === "VALIDATION_FAILED") {
        return fail(
          "VALIDATION_FAILED",
          "Validation failed — fix the reported errors before committing",
          422,
          { report: result.report },
        );
      }
      return fail(
        result.reason ?? "COMMIT_FAILED",
        "Nothing to commit — no valid new or changed items",
        400,
        { report: result.report },
      );
    }

    return ok(result);
  },
  {
    route: "/api/admin/academic-config/bulk/commit",
    auth: "user",
    requiredRole: ["admin", "sysadmin"],
    rateLimit: { keyPrefix: "admin_academic_bulk_commit", maxRequests: 10, windowMs: 60_000 },
  },
);
