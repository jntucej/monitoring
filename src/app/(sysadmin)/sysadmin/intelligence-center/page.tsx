import type { Metadata } from "next";
import { IntelligenceCenter } from "@/components/intelligence/IntelligenceCenter";

export const metadata: Metadata = {
  title: "Intelligence Center",
  description:
    "Document Intelligence Engine — ingest, process, map, review and execute with verified, audited outcomes.",
};

export default function IntelligenceCenterPage() {
  return <IntelligenceCenter />;
}
