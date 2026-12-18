import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Faculty Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ faculty: class assignments, roll call, CIE/labs, mentees, the @agent knowledge loop, and schedule/leave operations.",
};

export default function LearningCenterFacultyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
