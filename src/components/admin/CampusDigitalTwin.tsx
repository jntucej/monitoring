"use client";
import React from "react";
import DataFetcher from "@/components/common/DataFetcher";

export default function CampusDigitalTwin() {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">CampusDigitalTwin</h2>
      <DataFetcher endpoint="/api/admin/campusdigitaltwin" />
    </div>
  );
}
