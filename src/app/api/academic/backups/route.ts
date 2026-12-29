import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { BackupSnapshot } from "@/contracts/classes";

interface BackupDbRow {
  id: string;
  entity_type: string;
  entity_id: string;
  snapshot: Record<string, unknown>;
  deleted_by: string | null;
  deleted_at: string;
  reason: string | null;
}

function toSnapshot(r: BackupDbRow): BackupSnapshot {
  return {
    id: r.id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    snapshot: r.snapshot,
    deletedBy: r.deleted_by,
    deletedAt: r.deleted_at,
    reason: r.reason,
  };
}

export const GET = withMutationGuard(async (req) => {
  const entityType = req.nextUrl.searchParams.get("entityType");
  const entityId = req.nextUrl.searchParams.get("entityId");

  let sql = `
    SELECT id, entity_type, entity_id, snapshot, deleted_by, deleted_at, reason
    FROM public.backup_snapshots
  `;
  const params: unknown[] = [];
  const conditions: string[] = [];

  if (entityType) { conditions.push(`entity_type = $${params.length + 1}`); params.push(entityType); }
  if (entityId) { conditions.push(`entity_id = $${params.length + 1}`); params.push(entityId); }

  if (conditions.length) sql += ` WHERE ${conditions.join(" AND ")}`;
  sql += ` ORDER BY deleted_at DESC LIMIT 100`;

  const res = await query<BackupDbRow>(sql, params);
  return ok(res.rows.map(toSnapshot));
}, { requiredRole: ["admin", "sysadmin", "hod"] });
