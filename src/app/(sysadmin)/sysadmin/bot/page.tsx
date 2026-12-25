"use client";

import { redirect } from "next/navigation";

/**
 * /sysadmin/bot — RETIRED (2026-12-25).
 *
 * The standalone white "Telegram Bot Assistant" page was consolidated into the
 * dark AI Agent Command Center. Its Telegram outpass/gateway controls now live
 * under /sysadmin/agent-command-center. This page is kept ONLY as a
 * redirect so existing bookmarks and the /sysadmin/announcements cross-link
 * keep working.
 *
 * Backend is unchanged: /api/bot/* endpoints (chat, telegram-sync,
 * telegram-verify, stream, session) still serve the Telegram gateway.
 */
export default function SysadminBotRedirect() {
  redirect("/sysadmin/agent-command-center");
}
