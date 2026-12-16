"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { reportClientError } from "@/lib/monitoring";

export default function StudentDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, {
      route: "student/dashboard",
      component: "StudentDashboardError",
      digest: error.digest,
    });
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-6">
      <div className="surface-card w-full max-w-md space-y-4 p-6 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-action-danger/10">
          <AlertTriangle className="size-6 text-action-danger" aria-hidden />
        </div>
        <h2 className="text-lg font-semibold text-text-primary">
          Dashboard could not load
        </h2>
        <p className="text-sm text-text-secondary">
          {error.message || "An unexpected error occurred while loading your dashboard."}
        </p>
        {error.digest ? (
          <p className="font-mono text-xs text-text-muted">ref: {error.digest}</p>
        ) : null}
        <button
          type="button"
          onClick={reset}
          className="surface-card inline-flex items-center gap-2 bg-action-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <RefreshCw className="size-4" aria-hidden />
          Try again
        </button>
      </div>
    </div>
  );
}
