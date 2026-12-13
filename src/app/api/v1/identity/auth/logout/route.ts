import { withIamAuth } from "@/lib/identity/authz";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock logout — clears the simulated session.
async function handlePOST() {
  return ok({ loggedOut: true, mockMode: true });
}

export const POST = withIamAuth(null, handlePOST);
