"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function HomeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Homepage error:", error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg-base px-6 text-text-primary">
      <h2 className="mb-4 text-2xl font-light tracking-tight">The story encountered a silence.</h2>
      <p className="mb-8 max-w-sm text-text-muted">
        Something unexpected occurred while rendering the gate monitor.
      </p>
      <div className="flex items-center gap-4">
        <button
          onClick={() => reset()}
          className="surface-card bg-bg-surface px-5 py-2.5 text-sm font-medium text-text-primary transition hover:bg-bg-elevated"
        >
          Try again
        </button>
        <Link
          href="/"
          className="text-text-secondary transition hover:text-text-primary"
        >
          Return to story
        </Link>
      </div>
    </div>
  );
}
