"use client"
import React from "react"
import DataFetcher from "@/components/common/DataFetcher"

export default function HealthDashboard() {
  return (
    <div className="p-4 border rounded mb-4">
      <h3 className="text-lg font-medium mb-2">HealthDashboard</h3>
      <DataFetcher endpoint="/api/principal/healthdashboard" />
    </div>
  );
}
