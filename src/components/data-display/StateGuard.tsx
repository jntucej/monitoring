"use client";

import React, { useState, useEffect } from "react";

interface StateGuardProps {
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

export function StateGuard({
  isLoading = false,
  isError = false,
  errorMessage = "Failed to load operational data.",
  isEmpty = false,
  emptyTitle = "No records found",
  emptyDescription = "There are currently no items matching your filter criteria.",
  onRetry,
  children
}: StateGuardProps) {
  const [slowLoad, setSlowLoad] = useState(false);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isLoading) {
      timer = setTimeout(() => {
        setSlowLoad(true);
      }, 8000);
    } else {
      setSlowLoad(false);
    }
    return () => clearTimeout(timer);
  }, [isLoading]);

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <div className="h-10 bg-slate-200 rounded-lg animate-pulse w-1/3"></div>
        <div className="space-y-3">
          <div className="h-16 bg-slate-200 rounded-xl animate-pulse"></div>
          <div className="h-16 bg-slate-200 rounded-xl animate-pulse"></div>
          <div className="h-16 bg-slate-200 rounded-xl animate-pulse"></div>
        </div>
        {slowLoad && (
          <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-sm flex items-center justify-between">
            <span>Server response is taking longer than expected. Please check your connection.</span>
            {onRetry && (
              <button
                onClick={onRetry}
                className="px-3 py-1 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center bg-rose-50 border border-rose-200 rounded-2xl my-6">
        <h3 className="text-lg font-bold text-rose-900 mb-1">Error Loading Data</h3>
        <p className="text-sm text-rose-700 mb-4">{errorMessage}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 shadow-sm transition-colors"
          >
            Retry Request
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="p-12 text-center bg-white border border-slate-200 rounded-2xl my-6 shadow-sm">
        <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-400">
          📂
        </div>
        <h3 className="text-base font-bold text-slate-800 mb-1">{emptyTitle}</h3>
        <p className="text-sm text-slate-500 max-w-sm mx-auto">{emptyDescription}</p>
      </div>
    );
  }

  return <>{children}</>;
}
