import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/cej/outbox";

/**
 * POST /api/admin/curriculum/import
 *
 * Bulk-imports pre-made curriculum subjects (or full JSON payloads) into
 * public.curriculum_subjects. Each row is validated and staged with
 * idempotency + outbox + audit trail in one transaction.
 *
 * Body: {
 *   regulationId: string,
 *   semesterNo?: number,
 *   subjects: Array<{
 *     courseCode: string, courseName: string, credits?: number,
 *     category?: "CORE"|"PC"|"MINOR"|"MAJOR"|"ELECTIVE"|"MOOC"|"LAB"|"PROJECT",
 *     optionLabel?: string, optionHelperText?: string, badgeText?: string,
 *     isRecommendedDefault?: boolean, isMoocEquivalent?: boolean
 *   }>
 * }
 */
async function handlePost(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));
    const regulationId: string = body.regulationId;
    const semesterNo: number = body.semesterNo ?? 1;
    const subjects: any[] = body.subjects ?? [];

    if (!regulationId || subjects.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "regulationId and subjects[] are required" } },
        { status: 400 }
      );
    }

    // Verify regulation exists and is active
    const regRes = await query(
      `SELECT code, status FROM public.academic_regulations WHERE code = $1 AND is_active = TRUE LIMIT 1`,
      [regulationId]
    );
    if (regRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "REGULATION_NOT_FOUND", message: `Regulation ${regulationId} not found or not active` } },
        { status: 404 }
      );
    }

    const validCategories = new Set(["CORE","PC","MINOR","MAJOR","ELECTIVE","MOOC","LAB","PROJECT"]);

    // Normalize + validate each row
    const cleanRows: any[] = [];
    const rejected: any[] = [];
    for (const s of subjects) {
      const courseCode = String(s.courseCode ?? s.course_code ?? "").trim().toUpperCase();
      const courseName = String(s.courseName ?? s.course_name ?? "").trim();
      const credits = Number(s.credits ?? 3);
      const category = String(s.category ?? "CORE").toUpperCase();
      if (!courseCode) { rejected.push({ raw: s, reason: "courseCode is required" }); continue; }
      if (!courseName) { rejected.push({ raw: s, reason: "courseName is required" }); continue; }
      if (credits < 1 || credits > 6) { rejected.push({ raw: s, reason: `credits ${credits} outside 1–6` }); continue; }
      if (!validCategories.has(category)) { rejected.push({ raw: s, reason: `category ${category} not in allowed set` }); continue; }
      cleanRows.push({
        courseCode, courseName, credits, category,
        optionLabel: s.optionLabel ?? null,
        optionHelperText: s.optionHelperText ?? null,
        badgeText: s.badgeText ?? s.category ?? null,
        isRecommendedDefault: Boolean(s.isRecommendedDefault),
        isMoocEquivalent: Boolean(s.isMoocEquivalent),
      });
    }

    if (cleanRows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "ALL_ROWS_INVALID", message: "No valid rows to import", rejected } },
        { status: 422 }
      );
    }

    const idempKey = `cej.curriculum.import.${regulationId}.${semesterNo}.${Date.now()}`;

    const result = await withOutboxTransaction(
      async (client) => {
        let inserted = 0;
        let updated = 0;
        for (const row of cleanRows) {
          const res = await client.query(
            `INSERT INTO public.curriculum_subjects
               (regulation_id, semester_no, course_code, course_name, credits, category,
                option_label, option_helper_text, badge_text,
                is_recommended_default, is_mooc_equivalent, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, TRUE)
             ON CONFLICT (regulation_id, semester_no, course_code) DO UPDATE
               SET course_name = EXCLUDED.course_name,
                   credits = EXCLUDED.credits,
                   category = EXCLUDED.category,
                   option_label = COALESCE(EXCLUDED.option_label, curriculum_subjects.option_label),
                   option_helper_text = COALESCE(EXCLUDED.option_helper_text, curriculum_subjects.option_helper_text),
                   badge_text = COALESCE(EXCLUDED.badge_text, curriculum_subjects.badge_text),
                   is_recommended_default = EXCLUDED.is_recommended_default,
                   is_mooc_equivalent = EXCLUDED.is_mooc_equivalent,
                   updated_at = now()
             RETURNING (xmax = 0) AS is_insert`,
            [
              regulationId, semesterNo, row.courseCode, row.courseName,
              row.credits, row.category,
              row.optionLabel, row.optionHelperText, row.badgeText,
              row.isRecommendedDefault, row.isMoocEquivalent
            ]
          );
          if (res.rows[0]?.is_insert) inserted++; else updated++;
        }
        return { inserted, updated, total: cleanRows.length };
      },
      [
        {
          idempotencyKey: idempKey,
          source: "cej_curriculum",
          eventType: "CEJ_CURRICULUM_IMPORTED",
          entityRef: regulationId,
          payload: {
            regulationId,
            semesterNo,
            inserted: "computed", updated: "computed",
            total: cleanRows.length,
            rejectedCount: rejected.length
          },
          actorId: actor.userId,
          actorRole: actor.role,
        }
      ],
      { currentUserId: actor.userId }
    );

    const { data: counts } = result;

    return NextResponse.json({
      success: true,
      data: {
        regulationId,
        semesterNo,
        inserted: counts.inserted,
        updated: counts.updated,
        rejected: rejected.length,
        rejectedDetails: rejected,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
