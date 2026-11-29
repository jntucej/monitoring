import { redirect } from "next/navigation";

/**
 * /student — the Student OS entry. The JJR23 dashboard is the home now
 * (context banner + KPI strip + gate modal); the legacy widget grid lives
 * at /student/legacy-home for reference and is not in the nav.
 */
export default function StudentEntry() {
  redirect("/student/dashboard");
}
