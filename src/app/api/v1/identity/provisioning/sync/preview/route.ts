import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { ok, validationError } from "@/lib/identity/envelope";
import { query } from "@/lib/postgres";

export const dynamic = "force-dynamic";

/**
 * Provisioning sync preview — reports current linked/unlinked identity
 * counts against the real external_identities table. No mutation.
 */
async function handlePOST(_req: NextRequest) {
  const { rows } = await query<{ linked: number; unlinked: number }>(
    `SELECT
       COUNT(*) FILTER (WHERE unlinked_at IS NULL)::int AS linked,
       COUNT(*) FILTER (WHERE unlinked_at IS NOT NULL)::int AS unlinked
     FROM public.external_identities`,
  );
  const linked = rows[0]?.linked ?? 0;
  const unlinked = rows[0]?.unlinked ?? 0;

  return ok({
    synced: 0,
    wouldSync: linked,
    unlinked,
    mode: "preview",
    note: "External identity sync is handled at the OIDC callback; this reports current link counts.",
  });
}

export const POST = withIamMutation("manage_users", handlePOST);
