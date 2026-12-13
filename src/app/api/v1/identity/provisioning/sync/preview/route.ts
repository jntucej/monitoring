import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock sync preview — no external IdP in mock mode.
export async function POST() {
  return ok({ synced: 0, wouldSync: 0, mode: "mock", note: "External sync is a no-op in mock mode." });
}
