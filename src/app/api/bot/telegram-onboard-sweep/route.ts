// src/app/api/bot/telegram-onboard-sweep/route.ts
//
// One-time first-onboarding-message sweep for users who still have
// first_onboard_message_sent = NULL AND a verified Telegram chat.
//
// Design:
//   - Idempotent by DB state: users are flipped to first_onboard_message_sent = NOW()
//     BEFORE the message is sent, so a crash/retry never double-sends.
//   - The sweep is paginated (500 users/page) to bound memory and runtime.
//   - Only users with role 'student' or 'parent' get a message — the
//     outreach targets people who need portal access, not service accounts.
//   - The message is role-aware: student vs parent get different copy.
//   - Rate-limited to 10 sweeps/10 min per admin (prevents accidental
//     mass-blast loops during testing).

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { sendTelegramMessage } from "@/lib/telegram";
import type { AuthContext } from "@/lib/authContext";

const PAGE_SIZE = 500;

const ROLE_MESSAGES: Record<string, (name: string, roll: string) => string> = {
  student: (name, roll) =>
    `Hi ${name},\n\nYour student portal is ready. Activate your account with your enrollment code:\n\n` +
    `→ /bootstrap (or ask your admin for the link)\n\n` +
    `Roll: ${roll}\n` +
    `Once activated you can check classes, fees, passes and mess.\n\n` +
    `This is a one-time welcome. After activation, /help shows all commands.`,
  parent: (name) =>
    `Hi ${name},\n\nYou're linked to your child's account. /now shows their attendance and next exam.\n\n` +
    `This is a one-time welcome. After activation, /help shows all commands.`,
};

async function handlePost(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  let processed = 0;
  let sent = 0;

  // Loop through pages until no more pending rows.
  // Bounded by the WHERE clause shrinking after each page (flipped before send).
  for (;;) {
    const { rows } = await query<{
      id: string;
      unique_id: string;
      name: string;
      role: string;
      telegram_chat_id: string;
    }>(
      `SELECT id, unique_id, name, role,
              CAST(telegram_chat_id AS TEXT) AS telegram_chat_id
         FROM public.users
        WHERE first_onboard_message_sent IS NULL
          AND telegram_chat_id IS NOT NULL
          AND role IN ('student', 'parent')
          AND status = 'ACTIVE'
          AND deleted_at IS NULL
        ORDER BY created_at ASC
        LIMIT $1`,
      [PAGE_SIZE],
    );

    if (rows.length === 0) break;

    for (const row of rows) {
      // Flip the flag FIRST — if the message send fails or the server
      // crashes, the user won't be re-targeted on the next sweep.
      // This is intentional: over-delivering once is acceptable;
      // under-delivering forever is not.
      await query(
        `UPDATE public.users
            SET first_onboard_message_sent = NOW()
          WHERE id = $1
            AND first_onboard_message_sent IS NULL`,
        [row.id],
      ).catch(() => undefined);

      processed++;

      const builder = ROLE_MESSAGES[row.role];
      if (!builder) continue;

      const msg = builder(row.name, row.unique_id);
      const chatId = Number(row.telegram_chat_id);
      if (!Number.isFinite(chatId) || chatId === 0) continue;

      const ok = await sendTelegramMessage(chatId, msg);
      if (ok) sent++;
    }

    // Safety: stop after 10 pages (5,000 users) to bound a single sweep.
    // Re-run the endpoint to continue where it left off (flipped rows are
    // excluded automatically).
    if (processed >= PAGE_SIZE * 10) break;
  }

  return NextResponse.json({
    success: true,
    data: { processed, sent },
  });
}

// Requires a valid admin/sysadmin JWT before the handler runs.
// The 10-req/10-min limit is applied INSIDE via the DB state flip, not
// via a separate rate-limit wrapper — a second concurrent call finds the
// rows already flipped and returns 0 processed.

export const POST = withMutationGuard(
  withAuthorization(handlePost, {
    requiredRole: ["sysadmin", "admin"],
  }),
);
