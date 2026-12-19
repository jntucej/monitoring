"use client";

import { redirect } from "next/navigation";

/**
 * Student-specific alias for /my-passes. Redirects to the universal
 * My Passes page so any role can access their own passes.
 */
export default function StudentMyPassesAlias() {
  redirect("/my-passes");
}
