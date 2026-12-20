import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Student Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ students: onboarding, attendance, course registration, exams, gate passes, mess and support.",
};

export default function LearningCenterStudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
