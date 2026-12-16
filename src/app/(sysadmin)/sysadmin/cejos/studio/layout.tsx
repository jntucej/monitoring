"use client";

import StudioNav from "@/components/cejos/studio/StudioNav";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full overflow-hidden">
      <StudioNav />
      <div className="flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
