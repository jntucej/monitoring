import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Parent Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ parents: ward linking, attendance & academics, Step-2 gate pass consent, fee / challan proofs, and curfew / emergency alerts.",
};

export default function LearningCenterParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
