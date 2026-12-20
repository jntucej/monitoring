import { redirect } from "next/navigation";

/**
 * Fees & Scholarships pages removed from the student product (2026-12).
 * Redirect to the dashboard — fee ledger data is still reachable from the
 * admin side; the student UI no longer exposes them.
 */
export default function RemovedPage() {
  redirect("/student/dashboard");
}
