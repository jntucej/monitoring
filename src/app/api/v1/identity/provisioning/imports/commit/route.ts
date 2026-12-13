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
export async function POST(req: NextRequest) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("fileName + rows required", (e as { issues?: unknown }).issues);
  }
  const batch = await importService.commit(body.fileName, body.rows, "system");
  return ok(batch);
}
