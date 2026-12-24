// src/app/api/devices/route.ts
//
// Phase G — Hardware / CCTV device discovery & health.
//
// Discovery must NOT block other work. Unknown capability is reported as
// UNKNOWN — never ONLINE/SUPPORTED. Face recognition is never ON by default.
// ONVIF Profile M only where justified (cctv_justification table).
//
// Server-side authorization on every sensitive action.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { z } from "zod";

export const dynamic = "force-dynamic";

type CapabilityValue = boolean | "UNKNOWN";

function toCapability(v: boolean | null): CapabilityValue {
  if (v === null) return "UNKNOWN";
  return v;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || undefined; // gate_reader|cctv_camera|nvr|kiosk
  const gateId = searchParams.get("gate_id") || undefined;
  const includeHealth = searchParams.get("include_health") === "true";

  const params: (string | string[] | boolean)[] = [];
  let where = "WHERE di.is_active = TRUE";
  let i = 1;
  if (type) {
    where += ` AND di.device_type = $${i++}`;
    params.push(type);
  }
  if (gateId) {
    where += ` AND di.gate_id = $${i++}`;
    params.push(gateId);
  }

  const { rows: devices } = await query(
    `SELECT di.id, di.device_id, di.device_type, di.manufacturer, di.model,
            di.firmware, di.ip_address, di.mac_address, di.gate_id,
            di.direction_config, di.offline_buffering, di.registered_at,
            di.updated_at
       FROM public.device_inventory di
       ${where}
       ORDER BY di.device_type, di.device_id`,
    params
  );

  // Capabilities per device (NULL => UNKNOWN).
  const caps: Record<string, any> = {};
  if (devices.length > 0) {
    const ids = devices.map((d: any) => d.id);
    const capParamIndex = i++;
    params.push(ids);
    const { rows: capRows } = await query(
      `SELECT device_id, network_reachable, onvif_supported, onvif_profile,
              rtsp_available, line_crossing_analytics, tamper_detection,
              face_recognition, discovered_at, updated_at
         FROM public.device_capabilities
        WHERE device_id = ANY($${capParamIndex})`,
      ids
    );
    for (const c of capRows) {
      caps[c.device_id] = {
        network_reachable: c.network_reachable,
        onvif_supported: toCapability(c.onvif_supported),
        onvif_profile: c.onvif_profile ?? null,
        rtsp_available: toCapability(c.rtsp_available),
        line_crossing_analytics: toCapability(c.line_crossing_analytics),
        tamper_detection: toCapability(c.tamper_detection),
        face_recognition: c.face_recognition === true,
        discovered_at: c.discovered_at,
        updated_at: c.updated_at,
      };
    }
  }

  // Latest heartbeat / health state per device.
  const health: Record<string, any> = {};
  if (includeHealth && devices.length > 0) {
    const ids = devices.map((d: any) => d.id);
    const { rows: hbRows } = await query(
      `SELECT DISTINCT ON (device_id) device_id, state, last_successful_event,
              buffered_event_count, network_reachable, recorded_at
         FROM public.device_heartbeats
        WHERE device_id = ANY($1::uuid[])
        ORDER BY device_id, recorded_at DESC`,
      [ids]
    );
    for (const h of hbRows) {
      health[h.device_id] = {
        state: h.state,
        last_successful_event: h.last_successful_event,
        buffered_event_count: h.buffered_event_count,
        network_reachable: h.network_reachable,
        recorded_at: h.recorded_at,
      };
    }
  }

  const data = devices.map((d: any) => {
    const cap = caps[d.id] ?? {
      network_reachable: false,
      onvif_supported: "UNKNOWN",
      onvif_profile: null,
      rtsp_available: "UNKNOWN",
      line_crossing_analytics: "UNKNOWN",
      tamper_detection: "UNKNOWN",
      face_recognition: false,
      discovered_at: null,
      updated_at: null,
    };
    return {
      id: d.id,
      device_id: d.device_id,
      device_type: d.device_type,
      manufacturer: d.manufacturer ?? null,
      model: d.model ?? null,
      firmware: d.firmware ?? null,
      ip_address: d.ip_address ?? null,
      mac_address: d.mac_address ?? null,
      gate_id: d.gate_id ?? null,
      direction_config: d.direction_config ?? [],
      offline_buffering: d.offline_buffering,
      is_active: d.is_active,
      registered_at: d.registered_at,
      updated_at: d.updated_at,
      capabilities: cap,
      health: includeHealth ? (health[d.id] ?? { state: "UNKNOWN" }) : undefined,
    };
  });

  return ok({ devices: data, total: data.length });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  const schema = z.object({
    device_id: z.string().min(1),
    device_type: z.enum(["gate_reader", "cctv_camera", "nvr", "kiosk"]),
    manufacturer: z.string().optional(),
    model: z.string().optional(),
    firmware: z.string().optional(),
    ip_address: z.string().optional().nullable(),
    mac_address: z.string().optional().nullable(),
    gate_id: z.string().uuid().optional().nullable(),
    direction_config: z.array(z.enum(["IN", "OUT"])).optional(),
    offline_buffering: z.boolean().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return fail("INVALID_BODY", "Invalid device registration payload", 400);
  }

  const d = parsed.data;
  const { rows } = await query(
    `INSERT INTO public.device_inventory
       (device_id, device_type, manufacturer, model, firmware, ip_address,
        mac_address, gate_id, direction_config, offline_buffering, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING id, device_id, device_type`,
    [
      d.device_id, d.device_type, d.manufacturer ?? null, d.model ?? null,
      d.firmware ?? null, d.ip_address ?? null, d.mac_address ?? null,
      d.gate_id ?? null, d.direction_config ?? [], d.offline_buffering ?? false,
      d.notes ?? null,
    ]
  );
  const inserted = rows[0];

  // Default capabilities row with everything UNKNOWN (NULL), face_recognition=false.
  await query(
    `INSERT INTO public.device_capabilities
       (device_id, network_reachable, onvif_supported, onvif_profile,
        rtsp_available, line_crossing_analytics, tamper_detection, face_recognition)
     VALUES ($1, false, NULL, NULL, NULL, NULL, NULL, false)
     ON CONFLICT (device_id) DO NOTHING`,
    [inserted.id]
  );

  return ok({ device: inserted, note: "Capabilities default to UNKNOWN until discovered" }, 201);
}

export const GET = withApiChain(handleGet, {
  route: "/api/devices",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "operator", "supervisor", "hod", "hostel_manager", "deputy_warden"],
  rateLimit: { keyPrefix: "devices", maxRequests: 60 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/devices",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "devices_register", maxRequests: 20 },
  csrf: true,
});
