import { redirect } from "next/navigation";

/**
 * Page consolidated out of the student nav (see /student/sessions and dashboard).
 * This legacy route now redirects to /student/dashboard.
 */
export default function RemovedPage() {
  redirect("/student/dashboard");
}
