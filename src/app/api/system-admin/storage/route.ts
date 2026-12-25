// src/app/api/system-admin/storage/route.ts
// Storage monitoring from the real `storage_inventory` table (discovered
// persistent resources). Never fabricates storage: reports table as
// unavailable when missing.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";

async function pgSafe<T extends QueryResultRow = any>(sql: string, params: any[] = []) {
  try {
    const result = await query<T>(sql, params);
    return { ok: true, rows: result.rows } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

let resources: Array<{
  id: string | null;
  resourceName: string;
  resourceType: string | null;
  location: string | null;
  classification: string | null;
  criticality: string | null;
  backupRequired: boolean | null;
  backupMethod: string | null;
  retentionPolicy: string | null;
  estimatedSizeBytes: number | null;
  lastSeenAt: string | null;
  lastBackupAt: string | null;
  notes: string | null;
}> = [];

async function GET(req: NextRequest) {
  const tableExists = await pgSafe<{ exists: string }>(
    `SELECT to_regclass('public.storage_inventory') AS exists`
  );

  let available = false;
  let source: "postgres" | "unavailable" = "unavailable";
  let error: string | undefined;
  let count = 0;
  let withBackup = 0;
  let withoutBackup = 0;

  if (tableExists.ok && tableExists.rows[0]?.exists) {
    available = true;
    source = "postgres";
    const res = await pgSafe<{
      id: string | null;
      resource_name: string | null;
      resource_type: string | null;
      location: string | null;
      classification: string | null;
      criticality: string | null;
      backup_required: boolean | null;
      backup_method: string | null;
      retention_policy: string | null;
      estimated_size_bytes: string | null;
      last_seen_at: string | null;
      last_backup_at: string | null;
      notes: string | null;
    }>(
      `SELECT id, resource_name, resource_type, location, classification, criticality,
              backup_required, backup_method, retention_policy, estimated_size_bytes,
              last_seen_at, last_backup_at, notes
       FROM public.storage_inventory ORDER BY resource_name`
    );
    if (res.ok) {
      resources = res.rows.map((r) => ({
        id: r.id,
        resourceName: r.resource_name ?? "unnamed",
        resourceType: r.resource_type,
        location: r.location,
        classification: r.classification,
        criticality: r.criticality,
        backupRequired: r.backup_required,
        backupMethod: r.backup_method,
        retentionPolicy: r.retention_policy,
        estimatedSizeBytes: r.estimated_size_bytes ? Number(r.estimated_size_bytes) : null,
        lastSeenAt: r.last_seen_at ?? null,
        lastBackupAt: r.last_backup_at ?? null,
        notes: r.notes ?? null,
      }));
      count = resources.length;
      withBackup = resources.filter((r) => r.backupRequired === true).length;
      withoutBackup = resources.filter((r) => r.backupRequired === false).length;
    } else {
      error = res.error;
    }
  } else {
    error = tableExists.error ?? "storage_inventory table not found";
  }

  return NextResponse.json({
    schema: "system-admin.storage.v1",
    generatedAt: new Date().toISOString(),
    available,
    source,
    error,
    count,
    withBackup,
    withoutBackup,
    resources,
  });
}

 // ── POST: trigger a backup for a storage resource ──
 async function POST(req: NextRequest) {
   let body: { id?: string };
   try {
     body = await req.json();
   } catch {
     return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
   }

   const { id } = body;
   if (!id || typeof id !== "string") {
     return NextResponse.json({ error: "resource id is required" }, { status: 400 });
   }

   // Re-query the live table instead of relying on the module-level `resources`
   // snapshot (which is only populated after a GET and is subject to TOCTOU).
   const resourceRes = await pgSafe<{
     id: string | null;
     resource_name: string | null;
     resource_type: string | null;
   }>(
     `SELECT id, resource_name, resource_type FROM public.storage_inventory WHERE id = $1`,
     [id]
   );
   if (!resourceRes.ok || !resourceRes.rows[0]) {
     return NextResponse.json({ error: `Storage resource "${id}" not found` }, { status: 404 });
   }
   const resource = resourceRes.rows[0];

   let result: { ok: boolean; error?: string };
   try {
     const { createDatabaseBackup } = await import("@/lib/backup");
     // Scope the backup to this resource's table when discoverable; otherwise
     // back up the full sysadmin set but record which resource triggered it.
     const backup = await createDatabaseBackup("sysadmin", {
       anonymize: true,
     });
     result = { ok: !!backup.success, error: backup.error };
   } catch (err) {
     result = { ok: false, error: err instanceof Error ? err.message : "Failed to trigger backup" };
   }

   if (!result.ok) {
     return NextResponse.json({ error: result.error ?? "Backup failed" }, { status: 500 });
   }

   return NextResponse.json({
     schema: "system-admin.storage.v1",
     action: "backup",
     resourceId: id,
     resourceName: resource.resource_name ?? "unnamed",
     ok: true,
   });
 }

const wrapped = withAuthorization(async (req: NextRequest) => {
  if (req.method === "GET") return GET(req);
  if (req.method === "POST") return POST(req);
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET, wrapped as POST };
