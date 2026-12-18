import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Operator Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ gate operators: post binding, gate IN/OUT scanning, pass verification, shift handover, and privacy guardrails.",
};

export default function LearningCenterOperatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
