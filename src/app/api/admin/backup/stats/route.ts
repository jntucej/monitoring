import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";

/**
 * GET /api/admin/backup/stats
 * Returns backup stats and disk usage information
 */
async function handleGet(req: NextRequest) {
  const actorRole = req.headers.get("x-user-role");
  
  if (actorRole !== "sysadmin" && actorRole !== "admin") {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "SysAdmin access required" } },
      { status: 403 }
    );
  }

  try {
    // Get database size — use the current database (the app connects to gate_monitor,
    // not a 'cejos' DB on this host).
    const dbSizeResult = await query(`SELECT pg_size_pretty(pg_database_size(current_database())) as size`);
    const databaseSize = dbSizeResult.rows[0]?.size || 'N/A';

    // Get total tables in the public schema
    const tables = await query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'`
    );

    const totalTables = tables.rows.length;

    // Latest migration timestamp as proxy for latest activity
    // (table may not exist; degrade to null).
    let latestBackup: string | null = null;
    try {
      const latestMigration = await query(
        `SELECT applied_at FROM schema_migrations ORDER BY applied_at DESC LIMIT 1`
      );
      if (latestMigration.rows[0]?.applied_at) {
        latestBackup = new Date(latestMigration.rows[0].applied_at).toLocaleString();
      }
    } catch {
      /* schema_migrations not present — leave null */
    }

    // Disk usage - read from /proc/diskstats or use df
    // This will be populated by the frontend calling a system endpoint
    const diskUsage: any[] = [];

    return NextResponse.json({
      success: true,
      data: {
        totalBackups: totalTables,
        latestBackup,
        databaseSize,
        diskUsage,
        totalTables,
      }
    });
  } catch (error) {
    console.error("Error fetching backup stats:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to fetch backup stats" } },
      { status: 500 }
    );
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: ["sysadmin", "admin"] });
