"use client"
import React from "react"
import DataFetcher from "@/components/common/DataFetcher"

export default function MiniStackedBar() {
  return (
    <div className="p-4 border rounded">
      <h3 className="text-lg font-medium mb-2">MiniStackedBar</h3>
      <DataFetcher endpoint="/api/admin/ministackedbar" />
    </div>
  );
}
