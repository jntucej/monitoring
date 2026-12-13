/**
 * Identity API envelope helpers.
 *
 * Consistent response shape for /api/v1/identity/*:
 *   ok:  { success: true, data, meta: { requestId } }
 *   bad: { success: false, error: { code, message, details? }, meta: { requestId } }
 *
 * Distinct from the project-wide ok/err in src/lib/api-response.ts because
 * the IAM module adds `meta.requestId` for correlation and traceability.
 */

import { NextResponse } from "next/server";

let counter = 0;
function reqId(): string {
  counter = (counter + 1) % 0xffffff;
  return `rid-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(
    { success: true, data, meta: { requestId: reqId() } },
    { status }
  );
}

export function created<T>(data: T) {
  return ok(data, 201);
}

export function bad(code: string, message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      success: false,
      error: { code, message, ...(details !== undefined ? { details } : {}) },
      meta: { requestId: reqId() },
    },
    { status }
  );
}

export function notFound(message = "Not found") {
  return bad("NOT_FOUND", message, 404);
}

export function validationError(message: string, details?: unknown) {
  return bad("VALIDATION_ERROR", message, 400, details);
}

export function forbidden(message = "Forbidden") {
  return bad("FORBIDDEN", message, 403);
}

export function unauthorized(message = "Unauthorized") {
  return bad("UNAUTHORIZED", message, 401);
}
