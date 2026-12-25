// src/app/api/admin/analytics/report/route.ts
// Ad-hoc execution of a configurable report spec (advanced analytics
// builder). Admin-gated. The spec is validated against a fixed dataset +
// field whitelist (no arbitrary SQL / table names); values are $n
// parameters. See src/server/services/analytics/report-builder.ts.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import {
  DATASETS,
  executeReport,
  shapeResult,
  ReportSpecError,
  type ReportSpec,
} from "@/server/services/analytics/report-builder";

/** GET — the dataset registry (whitelisted datasets + fields) so the
 *  builder UI can offer real options instead of a free-text table name. */
async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  return NextResponse.json({
    success: true,
    data: {
      datasets: Object.entries(DATASETS).map(([key, ds]) => ({
        key,
        label: ds.label,
        table: ds.table,
        dateField: ds.dateField,
        fields: Object.entries(ds.fields).map(([field, f]) => ({ field, ...f })),
      })),
    },
  });
}

interface ReportBody {
  spec?: ReportSpec;
}

/** POST — run one report now (preview or export). */
async function handlePost(req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  let body: ReportBody;
  try {
    body = (await req.json()) as ReportBody;
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid JSON body" } },
      { status: 400 },
    );
  }
  const spec = body.spec;
  if (!spec?.dataset || !Array.isArray(spec.metrics)) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "spec.dataset and spec.metrics are required" } },
      { status: 400 },
    );
  }

  try {
    const result = await executeReport(spec);
    const shaped = shapeResult(result, spec);
    return NextResponse.json({
      success: true,
      data: {
        result,
        chart: {
          xKey: shaped.xKey,
          series: shaped.series,
          data: shaped.data,
        },
      },
    });
  } catch (e) {
    if (e instanceof ReportSpecError) {
      return NextResponse.json(
        { success: false, error: { code: e.code, message: e.message } },
        { status: 400 },
      );
    }
    console.error("analytics report execution error:", e);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: "Report execution failed" } },
      { status: 500 },
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/analytics/report",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});

export const POST = withApiChain(handlePost, {
  route: "/api/admin/analytics/report",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
