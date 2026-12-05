"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Upload, FileSpreadsheet } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { CsvBulkImporter } from "@/components/sysadmin/CsvBulkImporter";
import { BulkUserImportModal } from "@/components/sysadmin/BulkUserImportModal";

/**
 * DataImportManager — the real bulk-import features (student/user CSV import)
 * surfaced inside the SysAdmin dashboard, replacing the old standalone page.
 * Two modes, both backed by /api/users/bulk/* :
 *   - CSV  -> CsvBulkImporter (paste/upload + validate + commit)
 *   - Modal-> BulkUserImportModal (form-driven bulk create)
 *
 * Accepts ?deptCode=XXX to pre-fill the "preset import key" banner so the
 * operator uses the same department ID as the branch inspector.
 */
export function DataImportManager() {
  const [modal, setModal] = useState(false);
  const searchParams = useSearchParams();
  const deptCode = searchParams?.get("deptCode") || undefined;
  const presetDepartment = deptCode ? { code: deptCode, name: deptCode } : undefined;

  return (
    <WidgetBoundary name="data-import">
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <Upload className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <span className="text-sm font-semibold">Bulk Import — Students &amp; Users</span>
          <button
            type="button"
            onClick={() => setModal(true)}
            className="ml-auto inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Open Import Modal
          </button>
        </div>

        <Suspense fallback={null}>
          <CsvBulkImporter presetDepartment={presetDepartment} />
        </Suspense>

        <p className="text-[11px] text-zinc-500">
          Endpoints: <code>/api/users/bulk/validate</code> + <code>/api/users/bulk/commit</code> ·
          template downloadable · row-level validation before commit.
        </p>

        {modal && (
          <BulkUserImportModal
            onClose={() => setModal(false)}
            onSuccess={() => {
              setModal(false);
            }}
          />
        )}
      </div>
    </WidgetBoundary>
  );
}
