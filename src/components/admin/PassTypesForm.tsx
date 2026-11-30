"use client";
import React from "react";
import DataFetcher from "@/components/common/DataFetcher";

export default function PassTypesForm() {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">PassTypesForm</h2>
      <DataFetcher endpoint="/api/admin/passtypesform" />
    </div>
  );
}
