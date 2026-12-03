"use client"
import React from "react"
import DataFetcher from "@/components/common/DataFetcher"

export default function MiniHeatStrip() {
  return (
    <div className="p-4 border rounded">
      <h3 className="text-lg font-medium mb-2">MiniHeatStrip</h3>
      <DataFetcher endpoint="/api/admin/miniheatstrip" />
    </div>
  );
}
