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

// Discovery surface = registered USB/transport devices from storage_devices.
// There is no host-level block-device enumeration in this deployment (the
// app runs in a container without block-device access), so this honestly
// reports the registry rather than fabricating discovered hardware.
async function implGet() {
  try {
    const { rows } = await query(
      `SELECT device_name, COALESCE(device_model,'') AS device_model, COALESCE(device_serial,'') AS device_serial,
              COALESCE(device_transport,'unknown') AS device_transport, '' AS partition,
              COALESCE(filesystem,'') AS filesystem, COALESCE(filesystem_uuid,'') AS filesystem_uuid,
              device_name AS label, total_bytes, available_bytes, is_mounted AS mounted,
              COALESCE(mount_path, mount_point) AS mount_point, COALESCE(mount_options,'') AS mount_options,
              read_writable AS writable, health_status AS smart_health,
              CASE WHEN health_status='disconnected' THEN 'disconnected' ELSE 'present' END AS device_state,
              last_seen_at
       FROM public.storage_devices
       WHERE device_type LIKE 'usb%' OR device_transport = 'usb'
       ORDER BY last_seen_at DESC`);
    return NextResponse.json({ success: true, devices: rows, source: "storage_devices registry (no host block-device enumeration in container)" });
  } catch (e) { return dbErr(e); }
}

export const GET = withAuthorization(implGet, { requiredRole: SYSADMIN });
