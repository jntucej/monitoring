import { redirect } from "next/navigation";

// Legacy deep link → the consolidated Academics workspace (mentees tab).
export default function LegacyMentees() {
  redirect("/faculty/academics?tab=mentees");
}