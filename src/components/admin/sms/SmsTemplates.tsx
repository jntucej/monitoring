"use client";
import React from "react";
import DataFetcher from "@/components/common/DataFetcher";

export default function SmsTemplates() {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">SmsTemplates</h2>
      <DataFetcher endpoint="/api/admin/smstemplates" />
    </div>
  );
}
