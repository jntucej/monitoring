import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock sync preview — no external IdP in mock mode.
async function handlePOST() {
  return ok({ synced: 0, wouldSync: 0, mode: "mock", note: "External sync is a no-op in mock mode." });
}

export const POST = withIamMutation("manage_users", handlePOST);
