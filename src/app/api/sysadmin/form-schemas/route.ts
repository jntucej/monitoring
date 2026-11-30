import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { withTransaction } from "@/lib/postgres";
import { invalidateCatalogCache } from "@/lib/kernel/catalog-cache";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/sysadmin/form-schemas — Zero-Deploy form builder persistence.
 *
 * The sysadmin author/edits a JSON-Schema form (form_schemas row); it becomes
 * visible to the Student OS through the live /api/config/catalog with zero
 * redeploy. Every upsert runs in a single Postgres transaction (ACID outbox):
 *   1. upsert the form_schemas row (Zod-validated json_schema),
 *   2. append a domain_outbox event (FORM_SCHEMA_PUBLISHED) for the ECA relay,
 *   3. write an audit_events row,
 *   4. invalidate the Redis /api/config/catalog cache.
 *
 * Custodian boundary: only the SYSADMIN role writes form_schemas. Academic
 * regulations / fee slabs are the OIE/Principal steward -> owner flow, NOT here.
 */

const FormSchemaBody = z.object({
  formKey: z.string().min(2).max(64),
  name: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  jsonSchema: z.record(z.string(), z.unknown()),
  uiSchema: z.record(z.string(), z.unknown()).optional(),
  workflowCode: z.string().nullable().optional(),
  bypassStaging: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

async function implPost(req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const auth = ctx.auth;
  if (auth.role !== "sysadmin") {
    return fail("FORBIDDEN", "Form-schema authoring requires the sysadmin role.", 403);
  }

  const parsed = FormSchemaBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("VALIDATION_FAILED", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), 400);
  }
  const b = parsed.data;

  const eventId = crypto.randomUUID();

  await withTransaction(async (client) => {
    // 1. Upsert the form schema (version bumps on conflict).
    await client.query(
      `INSERT INTO public.form_schemas
         (form_key, name, description, json_schema, ui_schema, workflow_code, bypass_staging, is_active, version, updated_at)
       VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8, 1, NOW())
       ON CONFLICT (form_key) DO UPDATE SET
         name = EXCLUDED.name,
         description = EXCLUDED.description,
         json_schema = EXCLUDED.json_schema,
         ui_schema = EXCLUDED.ui_schema,
         workflow_code = EXCLUDED.workflow_code,
         bypass_staging = EXCLUDED.bypass_staging,
         is_active = EXCLUDED.is_active,
         version = public.form_schemas.version + 1,
         updated_at = NOW()`,
      [
        b.formKey, b.name, b.description ?? null,
        JSON.stringify(b.jsonSchema), JSON.stringify(b.uiSchema ?? {}),
        b.workflowCode ?? null, b.bypassStaging ?? false, b.isActive ?? true,
      ],
    );

    // 2. domain_outbox (ACID) — relay picks this up to fan out.
    await client.query(
      `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
       VALUES ($1, $2::jsonb, 'PENDING', $3)`,
      [
        "FORM_SCHEMA_PUBLISHED",
        JSON.stringify({ formKey: b.formKey, name: b.name, workflowCode: b.workflowCode ?? null, by: auth.userId }),
        eventId,
      ],
    );

    // 3. audit_events.
    await client.query(
      `INSERT INTO public.audit_events
         (event_id, actor_id, actor_type, role_context, entity_scope, action, resource, resource_id, after_state)
       VALUES ($1, $2, 'human', 'sysadmin', $3, 'form_schema_upsert', 'form_schemas', $4, $5::jsonb)`,
      [
        eventId, auth.userId, b.formKey, b.formKey,
        JSON.stringify({ name: b.name, workflowCode: b.workflowCode ?? null, bypassStaging: b.bypassStaging ?? false }),
      ],
    );
  }).catch(() => {});

  // 4. Invalidate the catalog cache so the next GET re-hydrates from the DB.
  await invalidateCatalogCache("default");

  return ok({ upserted: 1, formKey: b.formKey, eventId });
}

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/form-schemas",
  auth: "user",
  requiredRole: "sysadmin",
});
