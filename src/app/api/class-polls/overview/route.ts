// src/app/api/class-polls/overview/route.ts
// GET — cross-class poll overview for the admin lane: "what's happening in
// every class, right now". Per active class: open/closed poll counts, total
// votes, and whether a CR is active. admin/sysadmin only (they manage the
// whole system; the class detail page already gates the full voter records).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const { rows } = await query<{
    id: string;
    name: string;
    department_id: string;
    year: number;
    section: string;
    open_polls: number;
    closed_polls: number;
    total_votes: number;
    cr: number;
    last_poll_at: string | null;
  }>(
    `SELECT c.id::text, c.name, c.department_id, c.year, c.section,
            COALESCE(o.open_polls, 0) AS open_polls,
            COALESCE(o.closed_polls, 0) AS closed_polls,
            COALESCE(v.total_votes, 0) AS total_votes,
            (SELECT COUNT(*)::int FROM public.student_representatives r
              WHERE r.scope_type='class' AND r.scope_id = c.name
                AND r.status='active' AND r.valid_to >= CURRENT_DATE) AS cr,
            o.last_poll_at
       FROM public.classes c
       LEFT JOIN (
         SELECT g.class_id,
                COUNT(*) FILTER (
                  WHERE cm.metadata->'poll'->>'status' IS DISTINCT FROM 'closed')::int AS open_polls,
                COUNT(*) FILTER (
                  WHERE cm.metadata->'poll'->>'status' = 'closed')::int AS closed_polls,
                MAX(cm.created_at) AS last_poll_at
            FROM public.chat_messages cm
            JOIN public.chat_groups g ON g.id = cm.group_id
           WHERE cm.message_type = 'poll'
             AND g.class_id IS NOT NULL
           GROUP BY g.class_id
       ) o ON o.class_id = c.id::text
       LEFT JOIN (
         SELECT g.class_id, COUNT(v.id)::int AS total_votes
            FROM public.class_poll_votes v
            JOIN public.chat_messages cm ON cm.id = v.poll_message_id
            JOIN public.chat_groups g ON g.id = cm.group_id
           WHERE g.class_id IS NOT NULL
           GROUP BY g.class_id
       ) v ON v.class_id = c.id::text
      WHERE c.is_active = true AND c.name IS NOT NULL
      ORDER BY c.department_id, c.year, c.section`,
    [],
  );
  return ok({
    classes: rows.map((r) => ({
      classId: r.id,
      name: r.name,
      department: r.department_id,
      year: r.year,
      section: r.section,
      openPolls: r.open_polls,
      closedPolls: r.closed_polls,
      totalVotes: r.total_votes,
      hasCR: r.cr > 0,
      lastPollAt: r.last_poll_at,
    })),
  });
}

export const GET = withAuthorization(implGet, { requiredRole: ["admin", "sysadmin"] });
