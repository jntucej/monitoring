import { redirect } from "next/navigation";

/**
 * Legacy route kept so old links keep working.
 * The canonical student live-attendance experience lives at
 * /student/attendance/live (inside the student shell).
 */
export default function LegacyStudentConfirmPage() {
  redirect("/student/attendance/live");
}
