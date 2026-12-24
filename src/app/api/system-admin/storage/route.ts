// src/app/api/system-admin/storage/route.ts
// Storage monitoring from the real `storage_inventory` table (discovered
// persistent resources). Never fabricates storage: reports table as
// unavailable when missing.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";

async function pgSafe<T extends QueryResultRow = any>(sql: string) {
  try {
    const result = await query<T>(sql);
    return { ok: true, rows: result.rows } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function GET(req: NextRequest) {
  const tableExists = await pgSafe<{ exists: string }>(
    `SELECT to_regclass('public.storage_inventory') AS exists`
  );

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

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };
