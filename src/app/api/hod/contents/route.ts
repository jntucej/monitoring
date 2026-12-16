import { withMutationGuard } from "@/server/http/mutation-guard";
import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || "all";
    const search = searchParams.get("search") || "";

    const rows = await query(
      `SELECT id, title, category, author_name, created_at, status, priority, content 
       FROM department_contents 
       WHERE ($1 = 'all' OR category = $1)
         AND ($2 = '' OR title ILIKE $2 OR content ILIKE $2)
       ORDER BY created_at DESC 
       LIMIT 100`,
      [category, `%${search}%`]
    );

    const items = rows.rows;

    return ok({
      contents: items,
      categories: ["all", "Academics", "Exams", "Faculty", "Notices", "Laboratories"],
      summary: {
        total: items.length,
        active: items.filter((i: any) => i.status !== "Archived").length,
        pendingReview: items.filter((i: any) => i.status === "Review").length
      }
    });
  } catch (err: any) {
    return fail("INTERNAL_ERROR", err.message || "Failed to fetch department contents");
  }
}

async function implPost(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, category, priority, content, author_name } = body;

    if (!title || !content) {
      return fail("BAD_REQUEST", "Title and content are required");
    }

    const { rows: inserted } = await query(
      `INSERT INTO department_contents (title, category, priority, content, author_name, status)
       VALUES ($1, $2, $3, $4, $5, 'Published') RETURNING *`,
      [title, category || "Academics", priority || "Normal", content, author_name || "Department HOD"]
    );

    return ok({
      success: true,
      message: "Department content published successfully",
      item: inserted[0] ?? null,
    });
  } catch (err: any) {
    return fail("INTERNAL_ERROR", err.message || "Failed to publish department content");
  }
}

// Publishing department content is a privileged write: gate it behind
// authentication + the HOD/faculty admin roles and a same-origin check.
export const POST = withMutationGuard(implPost, {
  requiredRole: ["hod", "faculty", "admin", "sysadmin"],
});

export const GET = withAuthorization(implGet, { requiredRole: ['hod', 'principal', 'vice_principal', 'admin', 'sysadmin'] });
