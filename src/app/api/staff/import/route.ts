// src/app/api/staff/import/route.ts
//
// Phase C — Employee bulk import.
//
// Reuses the existing `user-import.ts` engine (roll-number driven, idempotent,
// skips existing rolls, audits). Staff rows are validated against the same
// required-field rules; `employee_id` is required for non-student roles.
//
// Server-side authorization: admin/sysadmin/hod only.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { validateImport, runBulkImport, type ImportRow } from "@/lib/user-import";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";

export const dynamic = "force-dynamic";

const ALLOWED_STAFF_ROLES: string[] = [
  "faculty", "staff", "operator", "admin", "sysadmin", "worker", "hod",
];

async function handlePost(req: NextRequest, { auth, body }: { auth: AuthContext; body: unknown }) {
  const payload = body as { records?: ImportRow[]; csv?: string; skipErrors?: boolean };
  const records = Array.isArray(payload?.records) ? payload.records : null;
  const csv = typeof payload?.csv === "string" ? payload.csv : undefined;
  const skipErrors = payload?.skipErrors !== false;

  if (!records && !csv) {
    return fail("INVALID_BODY", "records[] or csv is required", 400);
  }

  // Defense in depth: every record must carry a valid staff role + employee id.
  if (records) {
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (!ALLOWED_STAFF_ROLES.includes(r.role || "")) {
        return fail("INVALID_ROLE", `Row ${i + 1}: role must be one of ${ALLOWED_STAFF_ROLES.join(", ")}`, 400);
      }
      if (!r.employeeId && !r.uniqueId) {
        return fail("INVALID_BODY", `Row ${i + 1}: employee_id/unique_id is required for staff`, 400);
      }
      if (!r.name) {
        return fail("INVALID_BODY", `Row ${i + 1}: name is required`, 400);
      }
      if (!r.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) {
        return fail("INVALID_BODY", `Row ${i + 1}: valid email is required`, 400);
      }
    }
  }

  const outcome = await runBulkImport(csv ?? records!, auth.userId, skipErrors);

  return ok({
    imported: outcome.report.imported,
    skipped: outcome.report.skipped,
    invalid: outcome.report.invalid,
    totalRows: outcome.report.totalRows,
    rows: outcome.report.rows,
    committedRows: outcome.committedRows,
    bootstrapCodes: outcome.bootstrapCodes,
  });
}

export const POST = withApiChain(handlePost, {
  route: "/api/staff/import",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod"],
  rateLimit: { keyPrefix: "staff_import", maxRequests: 30 },
  csrf: true,
});
