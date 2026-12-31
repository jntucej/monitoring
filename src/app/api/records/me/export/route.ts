// src/app/api/records/me/export/route.ts
// GET  /api/records/me/export — aggregated own records as JSON.
// POST /api/records/me/export — { format: "pdf" | "json" } download.
// Reuses the real aggregate sources from /api/records/me; never queries the
// nonexistent user_records table.

import { NextRequest } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";

interface RecordsAggregate {
  attendance: { pct: number; period: string } | null;
  passes: { used: number; total: number; avgApprovalHours: number } | null;
  meals: { attended: number; total: number; avgRating: number } | null;
  events: { attended: number; upcoming: number } | null;
  achievements: { unlocked: number; inProgress: number } | null;
  complaints: { open: number; resolved: number; avgRating: number } | null;
  documents: { verified: number; pending: number } | null;
}

async function loadRecords(uid: string): Promise<RecordsAggregate> {
  const [attendance, passes, meals, events, achievements, complaints, documents] =
    await Promise.all([
      query<{ pct: string }>(
        `SELECT COALESCE(pct, 0) AS pct FROM (
           SELECT ROUND(100.0 * COALESCE(SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END), 0)
                      / NULLIF(SUM(CASE WHEN status IN ('PRESENT','ABSENT') THEN 1 ELSE 0 END), 0)) AS pct
           FROM public.attendance_records WHERE user_id = $1 AND period_no IS NOT NULL
         ) a`,
        [uid],
      ),
      query<{ used: string; total: string; avg: string }>(
        `SELECT COALESCE(COUNT(*) FILTER (WHERE status IN ('used','active')), 0) AS used,
                COALESCE(COUNT(*), 0) AS total,
                COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (approved_at - created_at)) / 3600.0) FILTER (WHERE approved_at IS NOT NULL), 1), 0) AS avg
         FROM public.permission_requests WHERE student_user_id = $1`,
        [uid],
      ),
      query<{ attended: string; rated: string; avg: string }>(
        `SELECT COALESCE(SUM(ms.count), 0) AS attended,
                COALESCE(SUM(mr.count), 0) AS rated,
                COALESCE(mr.avg_rating, 0) AS avg
         FROM (SELECT COUNT(*) AS count FROM public.mess_meal_served WHERE user_id = $1) ms
         CROSS JOIN (SELECT COUNT(*) AS count, COALESCE(ROUND(AVG(rating),1), 0) AS avg_rating
                     FROM public.mess_meal_reviews WHERE user_id = $1) mr`,
        [uid],
      ),
      query<{ attended: string; upcoming: string }>(
        `SELECT COALESCE(COUNT(*) FILTER (WHERE status = 'attended'), 0) AS attended,
                COALESCE(COUNT(*) FILTER (WHERE status = 'registered' AND ce.starts_at > now()), 0) AS upcoming
         FROM public.event_registrations er
         JOIN public.campus_events ce ON ce.id = er.event_id
         WHERE er.user_id = $1`,
        [uid],
      ),
      query<{ unlocked: string }>(
        `SELECT COALESCE(COUNT(*), 0) AS unlocked FROM public.user_achievements WHERE user_id = $1`,
        [uid],
      ),
      query<{ open: string; resolved: string }>(
        `SELECT COALESCE(COUNT(*) FILTER (WHERE status IN ('submitted','acknowledged','assigned','in_progress')), 0) AS open,
                COALESCE(COUNT(*) FILTER (WHERE status = 'resolved'), 0) AS resolved
         FROM public.complaints WHERE raised_by = $1`,
        [uid],
      ),
      query<{ verified: string; pending: string }>(
        `SELECT COALESCE(SUM(CASE WHEN pr.status IN ('APPROVED','ACTIVE','RETURNED') THEN 1 ELSE 0 END), 0) AS verified,
                COALESCE(SUM(CASE WHEN pr.status = 'PENDING' THEN 1 ELSE 0 END), 0) AS pending
         FROM public.permission_requests pr
         WHERE pr.student_user_id = $1 AND pr.document_url IS NOT NULL`,
        [uid],
      ),
    ]);

  return {
    attendance: attendance.rows[0]
      ? { pct: Number(attendance.rows[0].pct) || 0, period: "this month" }
      : null,
    passes: passes.rows[0]
      ? {
          used: Number(passes.rows[0].used),
          total: Number(passes.rows[0].total),
          avgApprovalHours: Number(passes.rows[0].avg) || 0,
        }
      : null,
    meals: meals.rows[0]
      ? {
          attended: Number(meals.rows[0].attended),
          total: Number(meals.rows[0].rated) || Number(meals.rows[0].attended),
          avgRating: Number(meals.rows[0].avg) || 0,
        }
      : null,
    events: events.rows[0]
      ? { attended: Number(events.rows[0].attended), upcoming: Number(events.rows[0].upcoming) }
      : null,
    achievements: achievements.rows[0]
      ? { unlocked: Number(achievements.rows[0].unlocked), inProgress: 0 }
      : null,
    complaints: complaints.rows[0]
      ? {
          open: Number(complaints.rows[0].open),
          resolved: Number(complaints.rows[0].resolved),
          avgRating: 0,
        }
      : null,
    documents: documents.rows[0]
      ? {
          verified: Number(documents.rows[0].verified),
          pending: Number(documents.rows[0].pending),
        }
      : null,
  };
}

function buildMinimalPdf(lines: string[]): Uint8Array {
  const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const content = [
    "BT",
    "/F1 11 Tf",
    "50 760 Td",
    ...lines.map((line, i) => (i === 0 ? `(${escape(line)}) Tj` : `0 -16 Td (${escape(line)}) Tj`)),
    "ET",
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

function recordsToLines(records: RecordsAggregate, exportedAt: string): string[] {
  const lines = [
    "My Records",
    `Exported at: ${exportedAt}`,
    "",
    `Attendance: ${records.attendance ? `${records.attendance.pct}% (${records.attendance.period})` : "—"}`,
    `Passes: ${records.passes ? `${records.passes.used}/${records.passes.total} (avg ${records.passes.avgApprovalHours}h approval)` : "—"}`,
    `Meals: ${records.meals ? `${records.meals.attended}/${records.meals.total} (avg rating ${records.meals.avgRating})` : "—"}`,
    `Events: ${records.events ? `${records.events.attended} attended, ${records.events.upcoming} upcoming` : "—"}`,
    `Achievements: ${records.achievements ? `${records.achievements.unlocked} unlocked` : "—"}`,
    `Complaints: ${records.complaints ? `${records.complaints.open} open, ${records.complaints.resolved} resolved` : "—"}`,
    `Documents: ${records.documents ? `${records.documents.verified} verified, ${records.documents.pending} pending` : "—"}`,
  ];
  return lines;
}

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const records = await loadRecords(ctx.auth.userId);
    return ok({ records, exportedAt: new Date().toISOString() });
  } catch (err) {
    console.error("records/me/export GET:", err);
    return fail("INTERNAL_ERROR", "Failed to export records.", 500);
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const body = (await req.json().catch(() => ({}))) as { format?: string };
    const format = (body.format ?? "json").toLowerCase();
    const records = await loadRecords(ctx.auth.userId);
    const exportedAt = new Date().toISOString();

    if (format === "pdf") {
      const bytes = buildMinimalPdf(recordsToLines(records, exportedAt));
      return new Response(bytes as unknown as BodyInit, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="my-records.pdf"',
          "Cache-Control": "no-store",
        },
      });
    }

    if (format !== "json") {
      return fail("VALIDATION_ERROR", "format must be pdf or json", 400);
    }

    return new Response(JSON.stringify({ success: true, records, exportedAt }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="my-records.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("records/me/export POST:", err);
    return fail("INTERNAL_ERROR", "Failed to export records.", 500);
  }
}

const ROLES = ["student", "faculty", "admin", "sysadmin", "principal", "hod", "parent", "guardian"] as const;

export const GET = withAuthorization(handleGet, { requiredRole: [...ROLES] });

export const POST = withMutationGuard(handlePost, {
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "records-me-export", maxRequests: 10, windowMs: 60_000 },
});
