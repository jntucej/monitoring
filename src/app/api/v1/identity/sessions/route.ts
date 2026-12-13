import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { sessionService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";
import type { SessionStatus } from "@/lib/identity/types";

export const dynamic = "force-dynamic";

const STATUSES: SessionStatus[] = ["active", "revoked", "expired"];

/**
 * List all identity sessions, newest activity first.
 *
 * Query: `?status=active` (optional) — filter to one session state.
 * Returns masked session ids only; raw tokens are never stored or returned.
 */
async function handleGET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get("status");
  const all = await sessionService.listAll();

  const filtered = status && STATUSES.includes(status as SessionStatus)
    ? all.filter((s) => s.status === status)
    : all;

  const sorted = [...filtered].sort(
    (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
  );

  return ok({ items: sorted, total: all.length, filtered: sorted.length });
}

export const GET = withIamAuth("view_sessions", handleGET);
