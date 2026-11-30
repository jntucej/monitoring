"use client"
import React from "react"
import DataFetcher from "@/components/common/DataFetcher"

export default function MiniDotCluster() {
  return (
    <div className="p-4 border rounded mb-4">
      <h3 className="text-lg font-medium mb-2">MiniDotCluster</h3>
      <DataFetcher endpoint="/api/principal/minidotcluster" />
    </div>
  );
}
