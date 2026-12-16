import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, validationError } from "@/lib/identity/envelope";
import { query } from "@/lib/postgres";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ userIds: z.array(z.string()).min(1), patch: z.record(z.string(), z.string()) });

/**
 * Bulk-update preview — reports which of the supplied user IDs exist in the
 * real users table and which fields would change. No mutation.
 */
async function handlePOST(req: NextRequest) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("userIds + patch required", (e as { issues?: unknown }).issues);
  }

  // Validate user IDs against the real users table (batch lookup, not mock).
  const ids = body.userIds;
  const placeholder = ids.map((_, i) => `$${i + 1}`).join(",");
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM public.users WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
    [ids],
  );
  const foundIds = new Set(rows.map((r) => r.id));
  const missing = ids.filter((id) => !foundIds.has(id));

  return ok({
    affected: foundIds.size,
    missing,
    patch: body.patch,
    committed: false,
  });
}

export const POST = withIamMutation("manage_users", handlePOST);
