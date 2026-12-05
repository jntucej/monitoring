import { redirect } from "next/navigation";

/**
 * /student — the Student OS entry. Redirects to the dashboard, which is the
 * fresh BFF-driven hub (/api/hub/student + catalog).
 */
export default function StudentEntry() {
  redirect("/student/dashboard");
}
