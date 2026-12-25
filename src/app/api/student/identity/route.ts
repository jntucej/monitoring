// src/app/api/student/identity/route.ts
// Self-service identity update for the caller's own student profile.
// The profile section in src/components/shared/profile/sections.tsx has
// always PATCHed this endpoint, but it did not exist — the UI toasted
// "Identity updated" on the 404. This route makes that save real.
//
// Scope: strictly the caller's own row (id = auth.userId, role = student).
// No cross-user writes; email uniqueness is enforced by the column
// constraint and checked explicitly for a clear error.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+\d][\d\s()-]{6,18}$/;

async function handlePatch(req: NextRequest, ctx: Ctx) {
  const { auth } = ctx;
  if (auth.role !== "student") return fail("FORBIDDEN", "Not allowed", 403);

  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return fail("VALIDATION_ERROR", "body required", 400);

  const sets: string[] = [];
  const params: unknown[] = [];

  if (b.name !== undefined) {
    const name = String(b.name ?? "").trim();
    if (name.length < 2 || name.length > 200) {
      return fail("VALIDATION_ERROR", "name must be 2–200 characters", 400);
    }
    params.push(name);
    sets.push(`name = $${params.length}`);
  }
  if (b.phone !== undefined) {
    const phone = String(b.phone ?? "").trim() || null;
    if (phone !== null && !PHONE_RE.test(phone)) {
      return fail("VALIDATION_ERROR", "phone looks invalid", 400);
    }
    params.push(phone);
    sets.push(`phone = $${params.length}`);
  }
  if (b.email !== undefined) {
    const email = String(b.email ?? "").trim();
    if (!EMAIL_RE.test(email)) {
      return fail("VALIDATION_ERROR", "email is not a valid address", 400);
    }
    const { rows: dup } = await query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.users WHERE email = $1 AND id <> $2`,
      [email, auth.userId],
    );
    if (Number(dup[0]?.n ?? 0) > 0) {
      return fail("CONFLICT", "That email is already in use by another account", 409);
    }
    params.push(email);
    sets.push(`email = $${params.length}`);
  }

  if (sets.length === 0) return fail("VALIDATION_ERROR", "No updatable fields provided", 400);

  // Only the caller's own row, and only while they are still a student.
  params.push(auth.userId);
  const { rowCount } = await query(
    `UPDATE public.users SET ${sets.join(", ")} WHERE id = $${params.length} AND role = 'student'`,
    params,
  );
  if (rowCount === 0) return fail("NOT_FOUND", "Profile not found", 404);

  await addAudit({
    action: "STUDENT_IDENTITY_UPDATED",
    userId: auth.userId,
    role: auth.role,
    details: { fields: sets.map((s) => s.split(" ")[0]) },
  });

  return ok({ updated: sets.map((s) => s.split(" ")[0]) });
}

export const PATCH = withApiChain(handlePatch, {
  route: "/api/student/identity",
  auth: "user",
  csrf: true,
  rateLimit: { windowMs: 60_000, maxRequests: 10 },
});
