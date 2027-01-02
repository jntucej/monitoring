import { errMsg } from "@/lib/err-msg";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import {
  executeReport,
  shapeResult,
  ReportSpecError,
  type ReportSpec,
} from "@/server/services/analytics/report-builder";

function getIdFromPath(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const filter = segments.filter((s) => s !== "run");
  return decodeURIComponent(filter[filter.length - 1]);
}

/**
 * POST /api/analytics/reports/[id]/run
 *
 * Runs a SAVED report. If the definition's `query_json` carries a valid
 * report spec (dataset + metrics, see report-builder), that spec is executed
 * through the whitelisted executor and the result (rows + chart shape) is
 * returned. Legacy definitions without a spec fall back to the original
 * "last 100 movement logs -> CSV" behaviour so old reports keep working.
 */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const id = getIdFromPath(req);
    const supabase = getSupabaseServiceClient();
    const now = new Date().toISOString();
    // Phase 3 §3C: the authenticated caller (enforced by withMutationGuard
    // requiredRole ['sysadmin','admin']) is recorded on the run for audit.
    const runBy = ctx.auth?.userId ?? null;

    const { data: report } = await supabase
      .from("saved_report_definitions")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!report) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Report not found" } },
        { status: 404 },
      );
    }

    // Phase 3 §3C: mark the run with an ownership audit field (last_run_by).
    // The DB-layer gate_app UPDATE policy is column-restricted (last_run +
    // last_run_by only) so the runner cannot re-point the report body.
    await supabase
      .from("saved_report_definitions")
      .update({ last_run: now, last_run_by: runBy })
      .eq("id", id);

    const spec = (report.query_json ?? {}) as ReportSpec;
    const specValid = Boolean(spec?.dataset && Array.isArray(spec.metrics) && spec.metrics.length > 0);

    if (specValid) {
      try {
        const result = await executeReport(spec);
        const shaped = shapeResult(result, spec);
        const headers = [
          ...shaped.series.map((s) => s.label),
        ];
        // CSV with a real header row from the report's own shape.
        const csvLines: string[] = [headers.join(",")];
        for (const row of result.rows) {
          csvLines.push(
            shaped.series
              .map((s) => {
                const v = row[s.key] as unknown;
                return typeof v === "number" ? String(v) : JSON.stringify(String(v ?? ""));
              })
              .join(","),
          );
        }
        return NextResponse.json({
          success: true,
          data: {
            reportId: id,
            reportName: report.name || "Report Execution",
            executedAt: now,
            rowCount: result.rowCount,
            table: { columns: headers, rows: result.rows },
            chart: { xKey: shaped.xKey, series: shaped.series, data: shaped.data },
            csv: csvLines.join("\n"),
            last_run_by: runBy,
            message: `Executed saved report '${report.name}' on ${result.dataset}.`,
          },
        });
      } catch (e) {
        if (e instanceof ReportSpecError) {
          return NextResponse.json(
            { success: false, error: { code: e.code, message: `Saved report is invalid: ${e.message}` } },
            { status: 400 },
          );
        }
        throw e;
      }
    }

    // Legacy fallback: definition has no usable spec — emit the last 100
    // movement logs as CSV (documented, not fabricated as a "report").
    const { data: scans } = await supabase
      .from("movement_logs")
      .select("id, timestamp, location_id, location_name, direction, reason, is_manual")
      .order("timestamp", { ascending: false })
      .limit(100);

    function sanitizeCsv(str: unknown): string {
      let val = String(str ?? "");
      if (/^[=+\-@\t\r]/.test(val)) val = "'" + val;
      return val.replace(/"/g, '""');
    }
    const rows: string[] = ["Timestamp,ScanID,GateID,Direction,Reason,Manual"];
    if (scans && scans.length > 0) {
      for (const s of scans as Array<Record<string, unknown>>) {
        const time = s.timestamp || now;
        const gate = s.location_name || s.location_id || "Unknown Gate";
        const dir = s.direction || "IN";
        const reason = s.reason || "-";
        const manual = s.is_manual ? "Y" : "N";
        rows.push(`"${sanitizeCsv(time)}","${sanitizeCsv(s.id)}","${sanitizeCsv(gate)}","${dir}","${reason}","${manual}"`);
      }
    } else {
      rows.push(`"${now}","N/A","N/A","N/A","NO_DATA","N/A"`);
    }
    const csvContent = rows.join("\n");

    return NextResponse.json({
      success: true,
      data: {
        reportId: id,
        reportName: report.name || "Report Execution",
        executedAt: now,
        rowCount: (scans && scans.length) || 0,
        legacy: true,
        last_run_by: runBy,
        csv: csvContent,
        message: "No report spec saved on this definition; ran the legacy movement-log export instead.",
      },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: { code: "SERVER_ERROR", message: errMsg(error) } }, { status: 500 });
  }
}

export const POST = withMutationGuard(handlePost, { requiredRole: ["sysadmin", "admin"] });
