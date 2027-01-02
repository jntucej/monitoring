"use client";

import StudioNav from "@/components/cejos/studio/StudioNav";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="studio-canvas flex h-full min-h-0 flex-col">
      <StudioNav />
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
