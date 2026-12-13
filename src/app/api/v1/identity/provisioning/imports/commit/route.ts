import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor, IamRouteContext } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { importService } from "@/lib/identity/services";
import { ok, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({
  fileName: z.string().default("import.csv"),
  rows: z.array(z.record(z.string(), z.string())).min(1),
});

/** Explicit commit of an import batch. */
async function handlePOST(req: NextRequest, _ctx: IamRouteContext<Record<string, never>>, actor: IamActor) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("fileName + rows required", (e as { issues?: unknown }).issues);
  }
  const batch = await importService.commit(body.fileName, body.rows, actor.userId);
  return ok(batch);
}

export const POST = withIamMutation("manage_imports", handlePOST);
