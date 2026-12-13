import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ userIds: z.array(z.string()).min(1), patch: z.record(z.string(), z.string()) });

async function handlePOST(req: NextRequest) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("userIds + patch required", (e as { issues?: unknown }).issues);
  }
  // Mock preview: report what would change, without mutating.
  return ok({ affected: body.userIds.length, patch: body.patch, committed: false });
}

export const POST = withIamMutation("manage_users", handlePOST);
