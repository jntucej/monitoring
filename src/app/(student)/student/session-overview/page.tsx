import { redirect } from "next/navigation";

/**
 * Legacy route — consolidated into /student/sessions (Sessions & Distribution).
 */
export default function LegacySessionPage() {
  redirect("/student/sessions");
}
