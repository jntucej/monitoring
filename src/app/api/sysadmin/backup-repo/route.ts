import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization, type AuthContext } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { errMsg } from "@/lib/err-msg";
import type { Role } from "@/lib/roles";

const SYSADMIN: Role[] = ["sysadmin"];
function dbErr(e: unknown) {
  return NextResponse.json({ success: false, error: { code: "DB_ERROR", message: errMsg(e) } }, { status: 500 });
}

import { createDatabaseBackup } from "@/lib/backup";

async function implGet() {
  try {
    const { rows: snaps } = await query(
      `SELECT s.id, s.snapshot_id, s.repository_path, s.tag, s.time, s.stats_json, s.checksum_verified,
              d.device_name, d.mount_point, d.health_status
       FROM public.repos_snapshots s LEFT JOIN public.storage_devices d ON d.id = s.device_id
       ORDER BY s.created_at DESC LIMIT 100`);
    const { rows: manifests } = await query(
      `SELECT id, run_id, started_at, completed_at, status, critical_ok, important_ok,
              resources_total, resources_ok, resources_failed, total_bytes, dedup_ratio, resource_details
       FROM public.backup_manifests ORDER BY started_at DESC LIMIT 50`);
    return NextResponse.json({ success: true, snapshots: snaps, manifests });
  } catch (e) { return dbErr(e); }
}

async function implPost(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({} as Record<string, unknown>));
    if (String(b.action ?? "") !== "backup_now") {
      return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: "unknown action" } }, { status: 400 });
    }
    // Real backup via the existing pg_dump-based implementation.
    const startedAt = new Date();
    const runId = `run-${startedAt.toISOString().replace(/[:.]/g, "-")}`;
    const { rows: prim } = await query<{ id: string }>(
      `SELECT id FROM public.storage_devices WHERE is_primary_backup LIMIT 1`);
    const primaryId = prim[0]?.id ?? null;
    try {
      const result = await createDatabaseBackup("sysadmin-ui");
      if (!result.success || !result.metadata) {
        throw new Error(result.error ?? "backup failed");
      }
      const meta = result.metadata;
      const bytes = meta.size ?? null;
      await query(
        `INSERT INTO public.backup_manifests
           (run_id, started_at, completed_at, status, primary_device, critical_ok, important_ok,
            resources_total, resources_ok, resources_failed, total_bytes, resource_details)
         VALUES ($1,$2,$3,'completed',$4,true,true,1,1,0,$5,$6::jsonb)`,
        [runId, startedAt.toISOString(), new Date().toISOString(), primaryId, bytes,
         JSON.stringify([{ name: meta.filename, category: "postgres", status: "ok", bytes, error: null }])]);
      await query(
        `UPDATE public.storage_devices SET last_backup_at = now() WHERE id = ANY(
           SELECT id FROM public.storage_devices WHERE is_primary_backup)`);
      return NextResponse.json({ success: true, manifest: { run_id: runId, file: meta.filename, bytes } });
    } catch (e) {
      await query(
        `INSERT INTO public.backup_manifests (run_id, started_at, completed_at, status, primary_device, error)
         VALUES ($1,$2,$3,'failed',$4,$5)`,
        [runId, startedAt.toISOString(), new Date().toISOString(), primaryId, errMsg(e)]).catch(() => undefined);
      return NextResponse.json({ success: false, error: { code: "BACKUP_FAILED", message: errMsg(e) } }, { status: 500 });
    }
  } catch (e) { return dbErr(e); }
}

export const GET = withAuthorization(implGet, { requiredRole: SYSADMIN });
export const POST = withMutationGuard(implPost, { requiredRole: SYSADMIN });
