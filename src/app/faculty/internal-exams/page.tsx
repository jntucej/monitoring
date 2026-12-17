import { redirect } from "next/navigation";

// Legacy deep link → the consolidated Academics workspace (internal tab).
export default function LegacyInternalExams() {
  redirect("/faculty/academics#internal");
}

// The internal-exams panel is mounted as a tab inside /faculty/academics.