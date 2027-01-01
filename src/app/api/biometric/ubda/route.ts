import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { UBDA_CAPABILITIES, UBDA_MODALITIES, UBDA_PROTOCOLS } from "@/lib/biometric/ubda";
import { listDevices } from "@/lib/biometric/repository";
import type { BiometricDevice } from "@/lib/biometric/contracts/types";

/** Closed compatibility status vocabulary. `UNIVERSALLY_COMPATIBLE` is
 * intentionally absent — no hardware claim is possible without physical
 * evidence, which only `HARDWARE_TESTED` / `ACCEPTED` may back. */
const UBDA_COMPATIBILITY_STATUSES = [
  "NOT_ASSESSED",
  "DOCUMENTATION_VERIFIED",
  "SIMULATOR_TESTED",
  "HARDWARE_TESTED",
  "ACCEPTED",
] as const;
type UbdaCompatibilityStatus = (typeof UBDA_COMPATIBILITY_STATUSES)[number];

/**
 * Read-only UBDA registry snapshot for the admin console.
 *
 * Returns:
 *  - the closed capability / modality / protocol / compatibility-status
 *    vocabularies (the contract the UI renders against)
 *  - every provisioned device with its negotiated protocol/adapter/capability
 *    metadata (from the device `metadata` jsonb), plus a computed
 *    `compatibility_status` that is never `UNIVERSALLY_COMPATIBLE`
 *
 * No simulated onboarding, no device auth, no writes: this route is a pure
 * registry view for the UI.
 */
function deviceCompatibilityStatus(device: BiometricDevice): UbdaCompatibilityStatus {
  // Simulated reference adapters are the only "tested" status achievable
  // without hardware evidence.
  if (device.simulated) return "SIMULATOR_TESTED";
  if (device.adapter_id && device.protocol) return "DOCUMENTATION_VERIFIED";
  return "NOT_ASSESSED";
}

async function handler(req: NextRequest) {
  const devices = await listDevices();
  const withUbda = devices.map((d) => ({
    ...d,
    compatibility_status: deviceCompatibilityStatus(d),
  }));
  return ok({
    vocabularies: {
      capabilities: [...UBDA_CAPABILITIES],
      modalities: [...UBDA_MODALITIES],
      protocols: [...UBDA_PROTOCOLS],
      compatibility_statuses: [...UBDA_COMPATIBILITY_STATUSES],
    },
    devices: withUbda,
  });
}

export const GET = withApiChain(handler, {
  route: "/api/biometric/ubda",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "biometric_ubda_get", maxRequests: 120, windowMs: 60_000 },
});
