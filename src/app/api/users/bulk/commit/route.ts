// src/app/api/users/bulk/commit/route.ts
// LIVE: called by CsvBulkImporter and BulkUserImportModal (sysadmin console).
// (The parallel /api/admin/users/bulk/* set is used by UserManagementPanel.)
import { errMsg } from "@/lib/err-msg";
import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { runBulkImport, type BulkImportReport } from "@/lib/user-import";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(req: NextRequest, context: { auth: AuthContext }) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawCsv = body.csv || body.csvText || body.content || null;
    const preRows = Array.isArray(body.rows) ? body.rows : null;

    // Accept either raw CSV text (fresh from the modal / importer) or a
    // pre-validated row array (older CsvBulkImporter path). runBulkImport
    // handles both via its csvInput union type.
    const payload: string | unknown[] = preRows ? preRows : rawCsv;
    if (payload == null || (typeof payload === "string" && !payload.trim())) {
      return NextResponse.json({ success: false, error: { message: "No CSV content supplied" } }, { status: 400 });
    }

    const outcome = await runBulkImport(
      payload as string | Array<import("@/lib/user-import").ImportRow>,
      context.auth.userId,
      body.skipErrors !== false
    );
    const report = outcome.report;

    // A per-row outcome that maps the commit result back onto the report for
    // any row that errored during the actual insert.
    const commitErrors = report.rows.filter((r) => r.status === "invalid" && r.reason.startsWith("commit failed"));
    void commitErrors;

    return NextResponse.json({
      success: true,
      data: {
        importedCount: report.imported,
        failedCount: report.invalid,
        skipped: report.skipped,
        report,
        // B7: per-row one-shot enrollment codes for freshly imported students,
        // so the admin can hand each out-of-band to redeem at /bootstrap?code=.
        // Also persisted in the enrollment_codes table (code_hash only).
        bootstrapCodes: outcome.bootstrapCodes,
        // One-time auto-generated password + PIN for freshly imported users.
        // Shown ONCE here (and in the exportable report); the DB stores
        // hashes only — no endpoint re-serves these later.
        onboardingCredentials: outcome.onboardingCredentials,
      } satisfies {
        importedCount: number;
        failedCount: number;
        skipped: number;
        report: BulkImportReport;
        bootstrapCodes: Array<{ row: number; roll: string | null; code: string }>;
        onboardingCredentials: Array<{
          row: number;
          roll: string | null;
          password: string;
          pin: string;
        }>;
      },
      // Also expose the classic shape for the older CsvBulkImporter caller.
      ...report,
      bootstrapCodes: outcome.bootstrapCodes,
      onboardingCredentials: outcome.onboardingCredentials,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: { message: errMsg(error) || "Commit failed" } }, { status: 500 });
  }
}

export const POST = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin"]});
