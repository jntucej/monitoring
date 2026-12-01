"use client";

import { redirect } from "next/navigation";

// This module now lives in the /sysadmin Mission Control dashboard as the
// "alumni-depro" view. Redirect so all data is in one canonical console.
export default function RedirectPage() {
  redirect("/sysadmin?view=alumni-depro");
}
