import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock logout — clears the simulated session.
export async function POST() {
  return ok({ loggedOut: true, mockMode: true });
}
