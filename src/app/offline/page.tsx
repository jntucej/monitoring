"use client";

import Link from "next/link";
import { WifiOff, RefreshCw, ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { COLLEGE } from "@/lib/college-config";
import { PhoneLink } from "@/components/shared/ContactLink";

export default function OfflinePage() {
  const [online, setOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return (
    <main
      id="main-content"
      className="min-h-dvh flex flex-col items-center justify-center bg-bg-base px-4 py-12 text-text-primary"
    >
      <div className="w-full max-w-md text-center space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/10">
          <WifiOff className="h-7 w-7 text-action-danger" aria-hidden />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            You appear to be offline
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted">
            {COLLEGE.shortName} portal requires a network connection to sign in,
            scan gate passes, and sync records. Check your connection and try
            again.
          </p>
        </div>

        {online ? (
          <p className="text-xs text-action-success font-medium">
            Connection restored — you can now continue.
          </p>
        ) : (
          <div className="surface-card bg-bg-surface p-4 text-left text-xs space-y-2 text-text-muted">
            <p>
              <strong className="text-text-secondary">If you are at a gate:</strong>{" "}
              the kiosk is in offline-buffering mode; scans are queued
              locally and will sync automatically when the connection returns.
            </p>
            <p>
              <strong className="text-text-secondary">Urgent?</strong>{" "}
              Contact the campus office at{" "}
              <PhoneLink phone={`+91${COLLEGE.phone}`} label={`+91 ${COLLEGE.phone}`} />
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to home
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-action-primary-hover"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Retry
          </button>
        </div>
      </div>
    </main>
  );
}
