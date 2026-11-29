import { redirect } from "next/navigation";

// Consolidated into /student/id?tab=identity|mess (digital ID + QR tabs).
// This route is a deep-link-only redirect; the QR surfaces live on the ID page.
export default function StudentQrRedirect() {
  redirect("/student/id?tab=mess");
}
