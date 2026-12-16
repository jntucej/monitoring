import type { Metadata } from "next";
import AppShell from "@/components/cejos/shell/AppShell";

export const metadata: Metadata = {
  title: "CEJ OS · AUTOPILOT",
  description:
    "CEJ OS / AUTOPILOT control plane — missions, agents, workers, tools, approvals and the Architecture Studio.",
};

export default function CejosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
