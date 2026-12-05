"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DigitalIdCard } from "@/components/student/DigitalIdCard";
import { RotatingMealQrCard } from "@/components/student/RotatingMealQrCard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { BlobTabs } from "@/components/ui/BlobTabs";
import { QrCode, UtensilsCrossed } from "lucide-react";

type IdTab = "identity" | "mess";

function StudentIdInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [tab, setTab] = useState<IdTab>(tabParam === "mess" ? "mess" : "identity");

  const hour = new Date().getHours();
  const mins = new Date().getMinutes();
  const inCurfew = hour > 21 || (hour === 21 && mins >= 30) || hour < 6;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-6 min-w-0">
      <div>
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-action-primary" />
          <h1 className="text-xl font-bold text-text-primary">Digital Campus ID</h1>
        </div>
        <p className="text-xs sm:text-sm text-text-muted mt-0.5">
          Your identity QR for gates and library, plus your rotating mess token for dining.
        </p>
      </div>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Present your secure campus QR identity, or your rotating mess token at dining"
        contextLabel="Digital Student Credential"
        severity={inCurfew ? "warn" : "ok"}
        statusPill={inCurfew ? "Curfew Window (21:30–06:00)" : "Active Credential"}
        statusSummary={
          inCurfew
            ? "Curfew hours (21:30–06:00) are active — an approved gate pass is required alongside your ID for off-campus movement."
            : "Carry your authenticated student QR for turnstiles and checkpoints."
        }
        primaryAction={{ label: "My Gate Passes", href: "/student/passes" }}
        secondaryAction={{ label: "New Pass Request", href: "/student/permissions/new" }}
      />
      <div className="max-w-md mx-auto sm:max-w-none space-y-3">
        <BlobTabs
          items={[
            { id: "identity", label: "Identity QR", icon: QrCode },
            { id: "mess", label: "Mess Token", icon: UtensilsCrossed },
          ]}
          value={tab}
          onChange={(next) => setTab(next as IdTab)}
        />
        {tab === "identity" ? (
          <>
            <DigitalIdCard />
            <div className="surface-card bg-bg-surface p-3.5 text-[11px] text-text-muted space-y-1">
              <p>
                <strong className="text-text-secondary">Save QR as PNG:</strong> Downloads a copy for offline use when mobile data is weak at the gate.
              </p>
              <p>
                <strong className="text-text-secondary">Re-issue QR:</strong> Immediately invalidates your previous QR token and generates a new signed code (use if you shared a screenshot).
              </p>
            </div>
          </>
        ) : (
          <RotatingMealQrCard />
        )}
      </div>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

export default function StudentIdPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentIdInner />
    </Suspense>
  );
}
