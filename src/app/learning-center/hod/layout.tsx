import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "HOD Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ Heads of Department: department scope, class oversight, course offerings, gate passes, exam governance and escalation.",
};

export default function LearningCenterHodLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
