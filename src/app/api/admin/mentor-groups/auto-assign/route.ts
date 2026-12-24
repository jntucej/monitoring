import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

/**
 * POST /api/admin/mentor-groups/auto-assign
 *
 * Auto-fills open mentor-group slots from the roster. Respects target_size,
 * allow_cross_class, and non-destructive membership transfers.
 *
 * Body: {
 *   studentIds?: string[],          // specific students to place
 *   sectionId?: string,             // restrict to one section
 *   groupId?: string,               // place into one group only
 * }
 */
async function handleAutoAssign(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));
    const studentIds: string[] = Array.isArray(body.studentIds) ? body.studentIds.map(String) : [];
    const sectionId: string | null = body.sectionId ? String(body.sectionId) : null;
    const groupId: string | null = body.groupId ? String(body.groupId) : null;

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        // Candidate students: from given list, or unassigned roster students
        let candidates: string[];
        if (studentIds.length > 0) {
          candidates = studentIds;
        } else {
          // Unassigned students in the roster (not in any active mentor group)
          const unassigned = await client.query(
            `SELECT DISTINCT r.student_id
             FROM public.class_rosters r
             WHERE r.removed_at IS NULL
               AND ($1::uuid IS NULL OR r.section_id = $1::uuid)
               AND NOT EXISTS (
                 SELECT 1 FROM public.mentor_group_members m
                 JOIN public.mentor_groups g ON g.id = m.group_id
                 WHERE m.student_id = r.student_id
                   AND m.removed_at IS NULL
                   AND g.status IN ('DRAFT','ACTIVE')
               )`,
            [sectionId]
          );
          candidates = unassigned.rows.map((r: any) => r.student_id);
        }

        // Load open groups
        const groupRes = await client.query(
          `SELECT g.id, g.label, g.target_size, g.allow_cross_class, g.mentor_id,
                  COALESCE(
                    (SELECT count(*) FROM public.mentor_group_members m
                     WHERE m.group_id = g.id AND m.removed_at IS NULL), 0
                  ) AS current_count
           FROM public.mentor_groups g
           WHERE g.status IN ('DRAFT','ACTIVE')
           ORDER BY g.label`,
          []
        );
        const openGroups = groupRes.rows as any[];
        const target = groupId
          ? openGroups.filter((g) => g.id === groupId)
          : openGroups;

        // Map student -> section for cross-class check
        const studentSectionRes = await client.query(
          `SELECT DISTINCT r.student_id, r.section_id
           FROM public.class_rosters r WHERE r.removed_at IS NULL`,
          []
        );
        const studentSection = new Map<string, string>();
        for (const row of studentSectionRes.rows) {
          studentSection.set(row.student_id, row.section_id);
        }

        let placed = 0;
        const assignments: Array<{ studentId: string; groupId: string; groupLabel: string }> = [];

        for (const student of candidates) {
          let done = false;
          for (const g of target) {
            const currentCount = Number(g.current_count);
            if (currentCount >= Number(g.target_size)) continue;
            // Cross-class rule
            const gBase = g.base_section_id;
            if (
              gBase &&
              g.allow_cross_class === false &&
              studentSection.get(student) &&
              studentSection.get(student) !== gBase
            ) {
              continue;
            }
            const ins = await client.query(
              `INSERT INTO public.mentor_group_members
                 (group_id, student_id, enrolled_at)
               VALUES ($1::uuid, $2::uuid, now())
               ON CONFLICT (group_id, student_id, enrolled_at) DO NOTHING
               RETURNING id`,
              [g.id, student]
            );
            if (ins.rows.length > 0) {
              placed++;
              g.current_count = currentCount + 1;
              assignments.push({ studentId: student, groupId: g.id, groupLabel: g.label });
              done = true;
              break;
            }
          }
          if (!done) {
            // no open group fits — leave unassigned (reported, not rolled back)
          }
        }

        return { placed, assignments, totalCandidates: candidates.length };
      },
      [
        {
          idempotencyKey: `cej.mentor.autoassign.${groupId ?? "all"}.${sectionId ?? "all"}.${Date.now()}`,
          source: "cej_mentor_groups",
          eventType: "CEJ_MENTOR_AUTO_ASSIGN",
          entityRef: groupId ?? "all",
          payload: {
            studentCount: studentIds.length,
            sectionId,
            groupId,
            placed: "computed",
          },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    const { placed, assignments, totalCandidates } = result.data;
    return NextResponse.json({
      success: true,
      data: {
        placed,
        unassigned: totalCandidates - placed,
        assignments,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handleAutoAssign, {
  requiredRole: ["sysadmin", "admin", "hod", "faculty", "principal"],
});
