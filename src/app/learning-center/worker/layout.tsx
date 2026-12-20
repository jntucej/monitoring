import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Worker Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ campus workers: shift/zone binding, the 3-tap task loop, housekeeping/estate duties, supervisor handoff proofs, and emergency muster.",
};

export default function LearningCenterWorkerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
