// src/app/api/classes/[id]/attendance/confirm/route.ts
// POST /api/classes/[id]/attendance/confirm — faculty/HOD confirms pending
//   (CR-marked) attendance rows for a class period.
// Body: { date: "YYYY-MM-DD", periodNo: number, entryIds?: string[] }
//   entryIds optional: confirm only those rows; otherwise confirm all pending
//   rows for (class, date, period).

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { isUuid } from "@/lib/utils";
import type { AuthContext } from "@/lib/authContext";
import { confirmPending } from "@/server/services/class-attendance-periods";

function getClassId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../classes/<id>/attendance/confirm
  return decodeURIComponent(segments[segments.length - 3] ?? "");
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const classId = getClassId(req);
  if (!classId || !isUuid(classId)) return fail("VALIDATION_ERROR", "classId required", 400);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const date = body.date ? String(body.date) : new Date().toISOString().slice(0, 10);
  const periodNo = Number(body.periodNo);
  if (!Number.isInteger(periodNo) || periodNo < 1) {
    return fail("VALIDATION_ERROR", "periodNo must be a positive integer", 400);
  }
  const entryIds = Array.isArray(body.entryIds)
    ? (body.entryIds as unknown[]).map((x) => String(x))
    : undefined;

  try {
    const result = await confirmPending({ actor: auth, classId, date, periodNo, entryIds });
    return ok({ classId, date, periodNo, ...result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to confirm";
    if (msg === "CLASS_NOT_FOUND") return fail("NOT_FOUND", "Class not found", 404);
    if (msg === "FORBIDDEN") return fail("FORBIDDEN", "Only faculty/HOD/admin can confirm", 403);
    return fail("DOMAIN_ERROR", msg, 400);
  }
}

export const POST = withMutationGuard(implPost, {});
