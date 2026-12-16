"use client";

import { Suspense } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS } from "@/components/operator/shared/OperatorUI";
import { OperatorChangePasswordCard } from "@/components/operator/profile/OperatorChangePassword";

function OperatorPasswordInner() {
  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Change Password"
        subtitle="Update your account password. You will be signed out of all devices after changing."
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Update operator account password and authentication credentials"
        contextLabel="Account Security"
        statusSummary="Ensure terminal and account security by regularly maintaining your login credentials."
        why="Updating passwords regularly protects security clearance levels and ensures gate logs are verifiably attributed."
        primaryAction={{ label: "Operator Profile", href: "/operator/profile" }}
        secondaryAction={{ label: "Kiosk PIN", href: "/operator/kiosk-pin" }}
      />

      <div className="mx-auto w-full max-w-lg">
        <OperatorChangePasswordCard />
      </div>

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorPasswordPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorPasswordInner />
    </Suspense>
  );
}
