import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hostel Manager Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ hostel managers: block warden oversight, hostel pass chain, curfew/roll checks, occupancy reconciliation, gate pass consumption, escalation to chief warden, and visitor management.",
};

export default function LearningCenterHostelManagerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
