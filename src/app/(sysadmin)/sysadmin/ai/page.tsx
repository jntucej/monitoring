"use client";

import { redirect } from "next/navigation";

/**
 * /sysadmin/ai — legacy alias. The sectioned control plane now lives at the
 * /sysadmin home dashboard, so this redirects there.
 */
export default function SysadminAIPage() {
  redirect("/sysadmin");
}
