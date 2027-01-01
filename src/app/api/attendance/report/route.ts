// src/app/api/attendance/report/route.ts
// GET /api/attendance/report
//   ?dateFrom=YYYY-MM-DD (default today)
//   &dateTo=YYYY-MM-DD   (default dateFrom)
//   &classId=<uuid>      (optional)
//   &format=json|csv     (default json)
//
// Principal / HOD / faculty / admin report: per-class, per-period attendance
// rollup + roster detail for every scheduled class period in the range, plus a
// CSV export. Range capped at 30 days.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { buildReport, toCsv } from "@/server/services/class-attendance-periods";

const ALLOWED = new Set([
  "faculty",
  "hod",
  "vice_principal",
  "principal",
  "admin",
  "sysadmin",
]);

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!ALLOWED.has(auth.role)) return fail("FORBIDDEN", "Not allowed", 403);

  const sp = new URLSearchParams(req.nextUrl.searchParams);
  const dateFrom = sp.get("dateFrom") ?? new Date().toISOString().slice(0, 10);
  const dateTo = sp.get("dateTo") ?? dateFrom;
  const classId = sp.get("classId");
  const format = (sp.get("format") ?? "json").toLowerCase();

  try {
    const report = await buildReport({ dateFrom, dateTo, classId });
    if (format === "csv") {
      const csv = toCsv(report);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="attendance-${dateFrom}-${dateTo}.csv"`,
        },
      });
    }
    return ok(report);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to build report";
    if (msg === "DATE_RANGE_REQUIRED" || msg === "INVALID_RANGE" || msg === "RANGE_TOO_LARGE") {
      return fail("VALIDATION_ERROR", msg, 400);
    }
    return fail("DOMAIN_ERROR", msg, 400);
  }
}

export const GET = withAuthorization(handleGet);
