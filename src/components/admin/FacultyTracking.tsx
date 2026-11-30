"use client";
import React from "react";
import DataFetcher from "@/components/common/DataFetcher";

export default function FacultyTracking() {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">FacultyTracking</h2>
      <DataFetcher endpoint="/api/admin/facultytracking" />
    </div>
  );
}
