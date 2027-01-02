// src/app/api/admin/academic-config/bulk/validate/route.ts
// POST /api/admin/academic-config/bulk/validate
//
// Dry-run validation for the unified academic configuration JSON import
// (regulations, per-semester courses, faculty assignments). Performs ZERO
// writes and returns a per-item report the admin UI renders as a preview:
//   { ok, summary, items: [{ kind, index, key, label, action, errors, warnings, diff }] }
//
// Request body (any of):
//   { payload: <config>, mode?: "all"|"regulations"|"courses"|"assignments", skipInvalid?: boolean }
//   { json: "<JSON string>", mode?: ... }
//   <config object or array directly>
// `?mode=` may also be supplied as a query param.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import {
  validateAcademicConfig,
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

  // Bare config object: strip UI-only envelope keys if present.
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
  async (req: NextRequest) => {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return fail("PAYLOAD_TOO_LARGE", "JSON payload exceeds 2 MB limit", 413);
    }

    const raw = await req.json().catch(() => null);
    const parsed = parseBulkBody(raw, req.nextUrl.searchParams.get("mode"));
    if (!parsed) {
      return fail(
        "VALIDATION",
        "Request body must be a JSON config object/array or { payload, mode }",
        400,
      );
    }
    if (parsed.payload === null || parsed.payload === undefined) {
      return fail("VALIDATION", "payload is required", 400);
    }

    let report;
    try {
      report = await validateAcademicConfig(parsed.payload, parsed.mode);
    } catch (err) {
      console.error("academic_config.validate_unhandled:", err);
      return fail("INTERNAL_ERROR", "Academic config validation failed on this host's schema", 500);
    }
    return ok(report);
  },
  {
    route: "/api/admin/academic-config/bulk/validate",
    auth: "user",
    requiredRole: ["admin", "sysadmin"],
    rateLimit: { keyPrefix: "admin_academic_bulk_validate", maxRequests: 30, windowMs: 60_000 },
  },
);
