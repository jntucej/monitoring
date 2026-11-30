"use client";
import React from "react";
import DataFetcher from "@/components/common/DataFetcher";

export default function SupportDashboard() {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">Support Dashboard</h2>
      <DataFetcher endpoint="/api/admin/supportdashboard" />
    </div>
  );
}
