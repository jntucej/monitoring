// src/app/api/admin/branches/route.ts
// Admin: list all branches + create a new branch in the live catalog.
// A new branch is a DB row, not a frontend deploy.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<{
    code: string; short_name: string; full_name: string;
    program_code: string; default_sections: string[];
    assignment_mode: string; auto_show_on_pages: boolean;
    linked_regulation_codes: string[]; is_active: boolean;
  }>(
    `SELECT code, short_name, full_name, program_code,
            COALESCE(default_sections, ARRAY['A']),
            assignment_mode, auto_show_on_pages,
            COALESCE(linked_regulation_codes, '{}'),
            is_active
       FROM public.academic_branches
      ORDER BY code`
  );
  return ok({
    branches: rows.map((r) => ({
      code: r.code,
      shortName: r.short_name,
      fullName: r.full_name,
      programCode: r.program_code,
      defaultSections: r.default_sections ?? ["A"],
      assignmentMode: r.assignment_mode === "MANUAL" ? "MANUAL" : "AUTO",
      autoShowOnPages: r.auto_show_on_pages,
      linkedRegulationCodes: r.linked_regulation_codes ?? [],
      isActive: r.is_active,
    })),
  });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as {
    code?: string;
    shortName?: string;
    fullName?: string;
    programCode?: string;
    defaultSections?: string[];
    assignmentMode?: "AUTO" | "MANUAL";
    autoShowOnPages?: boolean;
    linkedRegulationCodes?: string[];
  };
  if (!body?.code || !body.shortName) {
    return fail("VALIDATION", "code and shortName are required", 400);
  }
  const code = body.code.trim().toUpperCase();

  await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `INSERT INTO public.academic_branches
             (code, short_name, full_name, program_code,
              default_sections, assignment_mode, auto_show_on_pages,
              linked_regulation_codes, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
         ON CONFLICT (code) DO NOTHING`,
        [
          code,
          body.shortName,
          body.fullName || body.shortName,
          body.programCode || "B.Tech.",
          body.defaultSections?.length ? body.defaultSections : ["A"],
          body.assignmentMode === "MANUAL" ? "MANUAL" : "AUTO",
          body.autoShowOnPages ?? true,
          body.linkedRegulationCodes?.length ? body.linkedRegulationCodes : [],
        ]
      );
      return { code };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "BRANCH_CREATED",
      payload: { code },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId: auth.userId,
      actorRole: auth.role,
      actionKey: "admin.branch.create",
      payloadSnapshot: { code },
    }
  );
  await bumpCatalogCache();
  return ok({ code, status: "created" }, 201);
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/branches",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});

export const POST = withApiChain(implPost, {
  route: "/api/admin/branches",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
