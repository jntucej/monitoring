import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock session — in AUTH_MODE=mock this returns a simulated session.
// A real BFF session (HttpOnly cookie) will replace this later.
async function handleGET(_req: NextRequest) {
  return ok({
    authenticated: true,
    mockMode: true,
    userId: "usr-admin-001",
    role: "admin",
    sessionId: "mock-session-admin",
    expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
  });
}

export const GET = withIamAuth(null, handleGET);
