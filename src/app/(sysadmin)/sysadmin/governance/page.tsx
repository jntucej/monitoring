import { redirect } from "next/navigation";

export default function SysadminAliasPage() {
  // This sub-route is consolidated into the main /sysadmin control plane.
  redirect("/sysadmin");
}
