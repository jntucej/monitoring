import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query, withTransaction } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  if (!body || !body.packetId) {
    return fail("VALIDATION", "packetId required", 400);
  }

  const packetId = body.packetId;

  await withTransaction(async (client) => {
    const { rows: packets } = await client.query<{
      target_table: string;
      target_field: string;
      extracted_proposed_value: string;
    }>(
      `SELECT target_table, target_field, extracted_proposed_value
         FROM public.scan_request_packets
        WHERE id = $1::uuid FOR UPDATE`,
      [packetId]
    );

    if (packets.length === 0) throw new Error("Packet not found");
    const p = packets[0]!;

    await client.query(
      `UPDATE public.scan_request_packets SET status = 'APPROVED', updated_at = NOW() WHERE id = $1::uuid`,
      [packetId]
    );

    // Record audit trail
    await client.query(
      `INSERT INTO public.audit_trail (actor_id, action, entity_type, entity_id, details)
       VALUES ($1::uuid, 'SCAN_PACKET_APPROVED', $2, $3::uuid, $4::jsonb)`,
      [auth.userId, p.target_table, packetId, JSON.stringify({ field: p.target_field, value: p.extracted_proposed_value })]
    );
  });

  return ok({ success: true, message: "Scan packet approved and applied." });
}

export const POST = withApiChain(implPost, {
  route: "/api/scans/apply",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod", "principal"],
  csrf: true,
});
