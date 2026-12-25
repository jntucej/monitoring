// src/app/api/class-polls/batch/route.ts
// POST — staff/faculty multi-class poll fan-out.
// { question, options[], anonymous?, type?, closesAt?, classIds[] }
// Posts the same poll into each target class's class room and notifies
// each class's CR. Returns per-class status (posted / skipped-with-reason).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";

const ALL_ROLES = [
  "faculty", "hod", "admin", "sysadmin", "supervisor", "principal",
  "vice_principal", "dean",
] as const;

import { handleBatchPost } from "../route";

export const POST = withMutationGuard(
  (req: NextRequest, ctx: { auth: import("@/lib/authContext").AuthContext }) =>
    Promise.resolve(handleBatchPost(req, ctx.auth)),
  { requiredRole: [...ALL_ROLES] },
);
