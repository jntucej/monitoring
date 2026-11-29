"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { CampusMap } from "@/components/sysadmin/map/CampusMap";
import { Box, Compass } from "lucide-react";

export default function CampusMapPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <div className="h-screen w-full">
        <CampusMap height="100vh" />
      </div>
    </AuthGuard>
  );
}
