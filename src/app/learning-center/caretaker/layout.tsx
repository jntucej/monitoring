import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Caretaker Guide — Learning Center",
  description:
    "Role-based guide for JNTUH CEJ hostel caretakers: block custody, room/bed occupancy, nightly roll & curfew, maintenance dispatch, repair verification, and escalation.",
};

export default function LearningCenterCaretakerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
