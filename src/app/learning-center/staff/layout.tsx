import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ desk/counter/lab staff: desk scope, admissions & records, accounts & challans, academic section & library, lab readiness, and troubleshooting.",
};

export default function LearningCenterStaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
