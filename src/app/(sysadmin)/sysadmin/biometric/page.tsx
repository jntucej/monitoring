"use client";

import type { ReactNode } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { BiometricLivePanel } from "@/components/biometric/BiometricLivePanel";
import { BiometricDevicesPanel } from "@/components/biometric/BiometricDevicesPanel";
import { BiometricGatesPanel } from "@/components/biometric/BiometricGatesPanel";
import { BiometricEnrollmentsPanel } from "@/components/biometric/BiometricEnrollmentsPanel";
import { BiometricHistoryPanel } from "@/components/biometric/BiometricHistoryPanel";
import { BiometricUbdaPanel } from "@/components/biometric/BiometricUbdaPanel";
import type { UbdaModality } from "@/lib/biometric/ubda";

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="space-y-3">
      <div className="space-y-0.5">
        <h2 className="text-sm font-semibold text-text-primary md:text-base">{title}</h2>
        <p className="text-xs text-text-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

function BiometricConsole() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-lg font-bold text-text-primary md:text-xl">Biometric Gate Authentication</h1>
        <p className="text-xs text-text-muted md:text-sm">
          Hardware-independent biometric module: device provisioning, gate/enrollment administration,
          server-side authorization history, and a real-time monitor. Independent of the existing RFID
          and Gate Monitor surfaces.
        </p>
        <nav aria-label="Biometric sections" className="flex flex-wrap gap-2 text-xs">
          <a href="#live-monitor" className="text-action-primary hover:underline">Live Monitor</a>
          <a href="#devices-health" className="text-action-primary hover:underline">Devices &amp; Health</a>
          <a href="#gates" className="text-action-primary hover:underline">Gates</a>
          <a href="#enrollments" className="text-action-primary hover:underline">Enrollments</a>
          <a href="#history" className="text-action-primary hover:underline">History</a>
          <a href="#ubda" className="text-action-primary hover:underline">UBDA</a>
        </nav>
      </header>

      <Section
        id="live-monitor"
        title="Live Monitor"
        description="SSE-backed feed with reconnect replay, ordering and duplicate suppression."
      >
        <BiometricLivePanel />
      </Section>

      <Section
        id="devices-health"
        title="Devices & Health"
        description="Device credentials, gate assignment, heartbeat status and queue depth."
      >
        <BiometricDevicesPanel />
      </Section>

      <Section
        id="gates"
        title="Gates"
        description="Biometric gate policies, controller adapter type and direction/confidence requirements."
      >
        <BiometricGatesPanel />
      </Section>

      <Section
        id="enrollments"
        title="Enrollments"
        description="Canonical CEJOS user enrollments with opaque credential references and revocation."
      >
        <BiometricEnrollmentsPanel />
      </Section>

      <Section
        id="history"
        title="History"
        description="Durable biometric events and server-side authorization decisions."
      >
        <BiometricHistoryPanel />
      </Section>

      <Section
        id="ubda"
        title="Universal Device Adapter (UBDA)"
        description="Closed capability/protocol vocabularies, per-device compatibility status and adapter registry."
      >
        <BiometricUbdaPanel />
      </Section>
    </div>
  );
}

export default function SysadminBiometricPage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <BiometricConsole />
    </AuthGuard>
  );
}
