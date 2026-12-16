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

const DEVICE_COLS = `id, device_name, device_model, device_serial, device_type, mount_point,
  filesystem, filesystem_uuid, device_transport, total_bytes, available_bytes, last_seen_at,
  is_primary_backup, eligible_for_backup, read_writable, health_status, last_backup_at,
  last_verify_at, notes, is_mounted, mount_path, mount_options, registered_at`;
const DEVICE_TYPES = new Set(["usb_hdd","usb_ssd","internal_sata","internal_nvme","nas_nfs","nas_smb","network","local_dir"]);

async function implGet() {
  try {
    const { rows } = await query(`SELECT ${DEVICE_COLS} FROM public.storage_devices ORDER BY is_primary_backup DESC, device_name`);
    return NextResponse.json({ success: true, devices: rows });
  } catch (e) { return dbErr(e); }
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const b = await req.json().catch(() => ({} as Record<string, unknown>));
    const action = String(b.action ?? "register");
    if (action === "register") {
      const device_name = String(b.device_name ?? "").trim();
      const mount_point = String(b.mount_point ?? "").trim();
      const device_type = String(b.device_type ?? "usb_hdd");
      if (!device_name || !mount_point) {
        return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: "device_name and mount_point are required" } }, { status: 400 });
      }
      if (!DEVICE_TYPES.has(device_type)) {
        return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: `invalid device_type ${device_type}` } }, { status: 400 });
      }
      const num = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? BigInt(v) : typeof v === "number" ? BigInt(Math.trunc(v)) : null);
      const primary = b.is_primary_backup === true;
      const { rows } = await query<Record<string, unknown>>(
        `INSERT INTO public.storage_devices
           (device_name, device_model, device_serial, device_type, mount_point, filesystem,
            total_bytes, available_bytes, is_primary_backup, registered_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${DEVICE_COLS}`,
        [device_name, b.device_model ?? null, b.device_serial ?? null, device_type, mount_point,
         b.filesystem ?? null, num(b.total_bytes), num(b.available_bytes), primary, auth.userId]);
      if (primary) {
        await query(`UPDATE public.storage_devices SET is_primary_backup=false WHERE id <> $1 AND is_primary_backup`, [rows[0].id]);
      }
      return NextResponse.json({ success: true, device: rows[0] }, { status: 201 });
    }
    if (action === "set_primary") {
      const id = String(b.device_id ?? "");
      if (!id) return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: "device_id required" } }, { status: 400 });
      await query(`UPDATE public.storage_devices SET is_primary_backup=false WHERE is_primary_backup`);
      const { rows } = await query(
        `UPDATE public.storage_devices SET is_primary_backup=true, last_seen_at=now() WHERE id=$1 RETURNING ${DEVICE_COLS}`, [id]);
      if (!rows.length) return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "device not found" } }, { status: 404 });
      return NextResponse.json({ success: true, device: rows[0] });
    }
    if (action === "remove_registration") {
      const id = String(b.device_id ?? "");
      const { rows } = await query(`DELETE FROM public.storage_devices WHERE id=$1 RETURNING id`, [id]);
      if (!rows.length) return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "device not found" } }, { status: 404 });
      return NextResponse.json({ success: true, removed: id });
    }
    return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: `unknown action ${action}` } }, { status: 400 });
  } catch (e) { return dbErr(e); }
}

export const GET = withAuthorization(implGet, { requiredRole: SYSADMIN });
export const POST = withMutationGuard(implPost, { requiredRole: SYSADMIN });
