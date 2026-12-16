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

    // Fetch announcements, circulars, notifications or documents as institutional contents
    const rows = await query(
      `SELECT id, title, category, author_name, created_at, status, priority, content 
       FROM campus_contents 
       WHERE ($1 = 'all' OR category = $1)
         AND ($2 = '' OR title ILIKE $2 OR content ILIKE $2)
       ORDER BY created_at DESC 
       LIMIT 100`,
      [category, `%${search}%`]
    );

    // Fallback if table doesn't exist yet or is empty
    const items = rows.rows;

    return ok({
      contents: items,
      categories: ["all", "Circulars", "Hostel & Mess", "Exams", "Governance", "Security"],
      summary: {
        total: items.length,
        active: items.filter((i: any) => i.status !== "Archived").length,
        pendingReview: items.filter((i: any) => i.status === "Review").length
      }
    });
  } catch (err: any) {
    return fail("INTERNAL_ERROR", err.message || "Failed to fetch contents");
  }
}

async function implPost(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, category, priority, content, author_name } = body;

    if (!title || !content) {
      return fail("BAD_REQUEST", "Title and content are required");
    }

    // Try inserting into database if table exists
    const { rows: inserted } = await query(
      `INSERT INTO campus_contents (title, category, priority, content, author_name, status)
       VALUES ($1, $2, $3, $4, $5, 'Published') RETURNING *`,
      [title, category || "Circulars", priority || "Normal", content, author_name || "Institutional Admin"]
    );

    return ok({
      success: true,
      message: "Content published successfully",
      item: inserted[0] ?? null,
    });
  } catch (err: any) {
    return fail("INTERNAL_ERROR", err.message || "Failed to publish content");
  }
}

// Publishing institutional content is a privileged write: gate it behind
// authentication + the principal/admin roles and a same-origin check.
export const POST = withMutationGuard(implPost, {
  requiredRole: ["principal", "admin", "sysadmin"],
});

export const GET = withAuthorization(implGet, { requiredRole: ['principal', 'vice_principal', 'admin', 'sysadmin'] });
