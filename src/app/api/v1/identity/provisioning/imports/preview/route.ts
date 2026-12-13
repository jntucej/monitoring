import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { importService } from "@/lib/identity/services";
import { ok, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ rows: z.array(z.record(z.string(), z.string())).min(1) });

/** Dry-run preview: what would happen without committing. */
async function handlePOST(req: NextRequest) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("rows (array) required", (e as { issues?: unknown }).issues);
  }
  const report = await importService.validate(body.rows);
  const preview = body.rows.slice(0, 100).map((r, i) => ({
    row: i + 1,
    institutionalId: r.institutionalId ?? "—",
    email: r.email ?? "—",
    would: report.errors.some((e) => e.row === i + 1) ? "reject" : "create",
  }));
  return ok({ summary: report, preview });
}

export const POST = withIamMutation("manage_imports", handlePOST);
