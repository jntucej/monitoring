import { redirect } from "next/navigation";

// Legacy deep link → the consolidated Academics workspace (evaluations tab).
export default function LegacyEvaluations() {
  redirect("/faculty/academics?tab=evaluations");
}