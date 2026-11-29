"use client";

import React from "react";

interface ContextSituationBarProps {
  roleLabel: string;
  scopeLabel?: string;
  freshnessText?: string;
  onRefresh?: () => void;
}

export function ContextSituationBar({
  roleLabel = "HOD · CSE",
  scopeLabel = "Active Binding: III-IT-A",
  freshnessText = "Synced just now",
  onRefresh
}: ContextSituationBarProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div className="flex items-center space-x-2 flex-wrap gap-y-2">
        <span className="px-2.5 py-1 bg-[#14243A] text-white text-xs font-semibold rounded-lg">
          {roleLabel}
        </span>
        <span className="px-2.5 py-1 bg-teal-50 text-teal-700 border border-teal-200 text-xs font-medium rounded-lg">
          {scopeLabel}
        </span>
      </div>
      <div className="flex items-center space-x-3 text-xs text-slate-500 w-full sm:w-auto justify-between sm:justify-end">
        <span className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
          <span>{freshnessText}</span>
        </span>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
            title="Refresh Data"
          >
            ↻ Sync
          </button>
        )}
      </div>
    </div>
  );
}
