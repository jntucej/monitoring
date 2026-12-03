"use client";

import { redirect } from "next/navigation";

// Consolidated into the single Alumni & Deprovision view (internal tabs).
export default function RedirectPage() {
  redirect("/sysadmin?view=alumni");
}