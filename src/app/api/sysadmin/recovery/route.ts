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

import { restoreDatabaseBackup, listBackups } from "@/lib/backup";
import { getSupabaseServiceClient } from "@/lib/dbClient";

async function implGet() {
  try {
    const { rows: points } = await query(
      `SELECT id, snapshot_id, repository_path, is_protected, is_latest_good, protected_reason, created_at, tag, time
       FROM public.recovery_points ORDER BY created_at DESC LIMIT 100`);
    const { rows: tests } = await query(
      `SELECT id, test_type, status, started_at, completed_at, result, error, duration_ms, created_at
       FROM public.restore_tests ORDER BY created_at DESC LIMIT 50`);
    const { rows: classifications } = await query(
      `SELECT id, resource_name, resource_type, source_path, category, backup_included, backup_method, retention_days, notes
       FROM public.backup_classifications ORDER BY category, resource_name`);
    return NextResponse.json({ success: true, recovery_points: points, restore_tests: tests, classifications });
  } catch (e) { return dbErr(e); }
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const b = await req.json().catch(() => ({} as Record<string, unknown>));
    const action = String(b.action ?? "");
    if (action === "execute_restore") {
      const snapshotId = String(b.snapshot_id ?? "");
      const target = String(b.target ?? "staging");
      if (!snapshotId) return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: "snapshot_id required" } }, { status: 400 });
      if (target === "production" && req.headers.get("x-confirm-production-restore") !== "true") {
        return NextResponse.json({ success: false, error: { code: "CONFIRMATION_REQUIRED", message: "production restore requires header x-confirm-production-restore: true" } }, { status: 400 });
      }
      const { rows: snap } = await query<{ repository_path: string; snapshot_id: string }>(
        `SELECT repository_path, snapshot_id FROM public.repos_snapshots WHERE snapshot_id = $1 LIMIT 1`, [snapshotId]);
      if (!snap.length) return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "snapshot not found" } }, { status: 404 });
      const { rows: testRow } = await query<{ id: string }>(
        `INSERT INTO public.restore_tests (test_type, status, started_at) VALUES ($1,'running',now()) RETURNING id`,
        [`restore:${target}`]);
      const started = Date.now();
      try {
        // The snapshot's repository_path is the backup filename recorded by
        // createDatabaseBackup. Restore loads that JSON payload and applies
        // it under the checksum integrity gate.
        const backups = await listBackups();
        const match = backups.find((b) => b.filename === snap[0].repository_path);
        if (!match) throw new Error(`no backup payload found for snapshot ${snapshotId} (repository_path=${snap[0].repository_path})`);
        const { data: payloadRows } = await getSupabaseServiceClient().from("backups").select("data").eq("id", match.id).single();
        const payload = (payloadRows as { data?: Record<string, unknown[]> } | null)?.data;
        if (!payload) throw new Error("backup payload missing data column");
        const res = await restoreDatabaseBackup(payload as Record<string, never[]>, { expectedChecksum: match.checksum });
        if (!res.success) throw new Error(res.errors.join("; ") || "restore failed");
        await query(
          `UPDATE public.restore_tests SET status='passed', completed_at=now(), duration_ms=$2 WHERE id=$1`,
          [testRow[0].id, Date.now() - started]);
        return NextResponse.json({ success: true, test_id: testRow[0].id, target });
      } catch (e) {
        await query(
          `UPDATE public.restore_tests SET status='failed', completed_at=now(), duration_ms=$2, error=$3 WHERE id=$1`,
          [testRow[0].id, Date.now() - started, errMsg(e)]).catch(() => undefined);
        return NextResponse.json({ success: false, error: { code: "RESTORE_FAILED", message: errMsg(e) } }, { status: 500 });
      }
    }
    if (action === "run_restore_test") {
      const { rows: latest } = await query<{ snapshot_id: string }>(
        `SELECT snapshot_id FROM public.repos_snapshots ORDER BY created_at DESC LIMIT 1`);
      if (!latest.length) return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "no snapshot to test" } }, { status: 404 });
      const { rows: testRow } = await query<{ id: string }>(
        `INSERT INTO public.restore_tests (test_type, status, started_at) VALUES ('verification','running',now()) RETURNING id`);
      // Verification = snapshot row exists with a checksum-verified flag or a stats payload.
      const { rows: snap } = await query<{ checksum_verified: boolean; stats_json: unknown }>(
        `SELECT checksum_verified, stats_json FROM public.repos_snapshots WHERE snapshot_id = $1`, [latest[0].snapshot_id]);
      const ok = snap[0]?.checksum_verified === true || (snap[0]?.stats_json != null && Object.keys(snap[0].stats_json as object).length > 0);
      await query(
        `UPDATE public.restore_tests SET status=$2, completed_at=now(), result=$3 WHERE id=$1`,
        [testRow[0].id, ok ? "passed" : "failed", ok ? "snapshot recorded with stats/checksum" : "snapshot present but unverified"]);
      return NextResponse.json({ success: true, test_id: testRow[0].id, status: ok ? "passed" : "failed" });
    }
    return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: `unknown action ${action}` } }, { status: 400 });
  } catch (e) { return dbErr(e); }
}

export const GET = withAuthorization(implGet, { requiredRole: SYSADMIN });
export const POST = withMutationGuard(implPost, { requiredRole: SYSADMIN });
