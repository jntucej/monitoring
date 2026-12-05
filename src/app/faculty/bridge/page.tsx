import { redirect } from "next/navigation";

// Legacy deep link → the consolidated Academics workspace (bridge tab).
export default function LegacyBridge() {
  redirect("/faculty/academics?tab=bridge");
}