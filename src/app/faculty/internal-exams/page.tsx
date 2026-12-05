import { redirect } from "next/navigation";

// Legacy deep link → the consolidated Academics workspace (internal tab).
export default function LegacyInternalExams() {
  redirect("/faculty/academics?tab=internal");
}

// The internal-exams panel is mounted as a tab inside /faculty/academics.
// This re-exports it for any deep-link consumers that still import the
// standalone route as a component.
export { default as FacultyInternalExamsPanel } from "@/components/faculty/InternalExamsPanel";