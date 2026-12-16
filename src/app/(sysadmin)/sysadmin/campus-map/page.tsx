"use client";

import dynamic from "next/dynamic";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { Box, Compass } from "lucide-react";

const CampusMap = dynamic(
  () => import("@/components/sysadmin/map/CampusMap"),
  { ssr: false }
);

export default function CampusMapPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <div className="h-screen w-full">
        <CampusMap height="100vh" />
      </div>
    </AuthGuard>
  );
}
