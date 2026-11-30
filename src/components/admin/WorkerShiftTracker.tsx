"use client";
import React from "react";
import DataFetcher from "@/components/common/DataFetcher";

export default function WorkerShiftTracker() {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">WorkerShiftTracker</h2>
      <DataFetcher endpoint="/api/admin/workershifttracker" />
    </div>
  );
}
