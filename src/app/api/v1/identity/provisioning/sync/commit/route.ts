import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, validationError, bad } from "@/lib/identity/envelope";
import { query } from "@/lib/postgres";

export const dynamic = "force-dynamic";

/**
 * Provisioning sync preview/commit — reports linked external identity
 * counts against the real external_identities table. No external IdP
 * round-trip is performed here; the OIDC callback handles live linking.
 */
async function handlePOST(req: NextRequest) {
  let body;
  try {
    body = await req.json().catch(() => ({}));
  } catch {
    return validationError("JSON body required");
  }
  const { commit = false } = body as { commit?: boolean };

  // Real counts from the persistence layer.
  // This host's external_identities schema has no unlinked_at / last_auth_at
  // columns (only linked_at / status), so "unlinked" is derived from status.
  const { rows } = await query<{ linked: number; unlinked: number }>(
    `SELECT
       COUNT(*) FILTER (WHERE status <> 'unlinked')::int AS linked,
       COUNT(*) FILTER (WHERE status = 'unlinked')::int AS unlinked
     FROM public.external_identities`,
  );
  const linked = rows[0]?.linked ?? 0;
  const unlinked = rows[0]?.unlinked ?? 0;

  if (!commit) {
    return ok({ synced: 0, wouldSync: linked, mode: "preview", note: "External identity sync is handled at the OIDC callback; this reports current link counts." });
  }

  // Commit: mark stale unlinked identities older than 30 days as purged
  // (soft-delete via the ledger table only — no DROP).
  const { rows: purged } = await query<{ n: number }>(
    `UPDATE public.external_identities
        SET status = 'purged'
      WHERE status = 'unlinked'
        AND updated_at IS NOT NULL
        AND updated_at < NOW() - INTERVAL '30 days'
      RETURNING 1`,
  );
  return ok({ synced: linked, mode: "live", purged: purged.length, note: "Stale unlinked identities swept; no external IdP call." });
}

export const POST = withIamMutation("manage_users", handlePOST);
