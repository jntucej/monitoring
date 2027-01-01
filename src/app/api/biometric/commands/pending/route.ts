import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { authenticateDeviceRequest } from "@/lib/biometric/device-auth";
import { listPendingCommandsForDevice } from "@/lib/biometric/repository";

/** GET /api/biometric/commands/pending — device polls queued gate commands. */
export const GET = withApiChain(
  async (req: NextRequest) => {
    const auth = await authenticateDeviceRequest(req, "");
    if (!auth.ok) return fail(auth.code, auth.message, auth.status);
    const commands = await listPendingCommandsForDevice(auth.device);
    return ok({ commands });
  },
  {
    route: "/api/biometric/commands/pending",
    auth: "none",
    csrf: false,
    rateLimit: { keyPrefix: "biometric_command_poll", maxRequests: 300, windowMs: 60_000 },
  },
);
