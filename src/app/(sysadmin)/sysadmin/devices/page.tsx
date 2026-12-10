"use client";


import React, { useState, useCallback, useEffect } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";
import { useUIStore } from "@/stores/uiStore";
import { cn, formatDate } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import {
  Cpu,
  Fingerprint,
  ScanFace,
  ScanBarcode,
  QrCode,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Globe,
  ShieldCheck,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface DeviceSetting {
  id?: string;
  device_type: "thumb" | "face" | "barcode" | "qr";
  enabled: boolean;
  scope: string;
  scope_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface DeviceConfig {
  type: "thumb" | "face" | "barcode" | "qr";
  name: string;
  icon: typeof Fingerprint;
  description: string;
  accentColor: string;
}

const DEVICE_CONFIGS: DeviceConfig[] = [
  {
    type: "thumb",
    name: "Thumbprint Biometrics",
    icon: Fingerprint,
    description: "Biometric fingerprint scanner at entry/exit turnstiles for student and staff identity validation.",
    accentColor: "bg-action-success/20 text-action-success border-action-success/30",
  },
  {
    type: "face",
    name: "Facial Recognition Gate",
    icon: ScanFace,
    description: "AI optical facial scan camera for contactless gate passage and instant turnstile unlock.",
    accentColor: "bg-action-primary/20 text-action-primary border-action-primary/30",
  },
  {
    type: "barcode",
    name: "Barcode Scanner",
    icon: ScanBarcode,
    description: "Laser barcode reader for student physical ID card barcode verification and express pass checkout.",
    accentColor: "bg-unit-c/20 text-unit-c border-unit-c/30",
  },
  {
    type: "qr",
    name: "QR Code Scanner",
    icon: QrCode,
    description: "Dynamic high-density optical QR scanner for mobile digital passes and guest permits.",
    accentColor: "bg-action-warning/20 text-action-warning border-action-warning/30",
  },
];
export default function SysadminDevicesPage() {
const api = useApi();

  const { addToast } = useUIStore();
  const [settings, setSettings] = useState<Record<string, DeviceSetting>>({});
  const [loading, setLoading] = useState(true);
  const [updatingType, setUpdatingType] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/device-settings", {
        headers: api.getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load device settings");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const map: Record<string, DeviceSetting> = {};
        for (const item of json.data) {
          map[item.device_type] = item;
        }
        setSettings(map);
      }
    } catch {
      addToast({ variant: "error", message: "Failed to load device settings." });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  const handleToggle = async (config: DeviceConfig) => {
    const current = settings[config.type] || {
      device_type: config.type,
      enabled: false,
      scope: "global",
    };
    const targetState = !current.enabled;
    const targetId = current.id || config.type;

    setUpdatingType(config.type);
    try {
      const res = await fetch(`/api/admin/device-settings/${targetId}`, {
        method: "PATCH",
        headers: api.getHeaders(),
        body: JSON.stringify({
          enabled: targetState,
          scope: current.scope || "global",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to update device setting");
      }

      setSettings((prev) => ({
        ...prev,
        [config.type]: {
          ...current,
          ...json.data,
          enabled: targetState,
        },
      }));

      addToast({
        variant: "success",
        message: `${config.name} verification ${targetState ? "enabled" : "disabled"}.`,
      });
    } catch (err: unknown) {
      addToast({
        variant: "error",
        message: (err as Error).message || "Failed to toggle setting.",
      });
    } finally {
      setUpdatingType(null);
    }
  };

  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <div className="space-y-6 max-w-7xl mx-auto p-4 md:p-6">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Gate Hardware & Device Verification"
        purpose="Configure supported biometric authentication modes (fingerprint, facial recognition, QR, barcode) across gate turnstiles."
        statusSummary={`${Object.values(settings).filter((s: { enabled?: boolean }) => s.enabled).length} authentication modes active across ${Object.keys(settings).length} configured hardware verification modalities.`}
        why="Device authentication rules enforce institutional multi-factor verification standards at physical barrier turnstiles."
        primaryAction={{ label: "Gate Schedule", href: "/sysadmin/gate-schedule" }}
        secondaryAction={{ label: "Docker Services", href: "/sysadmin/docker-services" }}
      />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-2xl font-bold text-text-primary flex items-center gap-2">
              <Cpu className="w-6 h-6 text-action-primary" />
              Device Verification Settings
            </p>
            <p className="text-sm text-text-secondary mt-1">
              Configure automated gate turnstile and device scan verification methods across campus.
             </p>
           </div>
         </div>

        <div className="surface-card bg-amber-500/10 p-4 flex items-start gap-3.5">
          <AlertTriangle className="w-5 h-5 text-action-warning shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-action-warning">Hardware Readiness Notice</h3>
            <p className="text-xs text-amber-700/80 mt-0.5 leading-relaxed">
              Enable only when corresponding hardware is installed and tested.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {DEVICE_CONFIGS.map((config) => {
            const Icon = config.icon;
            const current = settings[config.type] || {
              device_type: config.type,
              enabled: false,
              scope: "global",
            };
            const isEnabled = !!current.enabled;
            const isBusy = updatingType === config.type;

            return (
              <Card
                key={config.type}
                className={cn(
                  "relative transition-all duration-200 border bg-bg-surface hover:border-[var(--primary)]/40",
                  isEnabled
                    ? "shadow-[0_0_20px_rgba(16,185,129,0.06)]"
                    : "border-border"
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className={cn("p-2.5 rounded-card", config.accentColor)}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <div>
                        <CardTitle className="text-base text-text-primary font-semibold">
                          {config.name}
                        </CardTitle>
                        <p className="text-xs text-text-muted font-mono mt-0.5">
                          type: {config.type}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant={isEnabled ? "success" : "offline"}
                      className="px-2.5 py-1 text-xs font-bold tracking-wide uppercase flex items-center gap-1.5"
                    >
                      {isEnabled ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-action-success" />
                          ENABLED
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-text-muted" />
                          DISABLED
                        </>
                      )}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-0">
                  <p className="text-xs text-text-secondary leading-relaxed min-h9">
                    {config.description}
                  </p>

                  <div className="surface-card flex items-center justify-between pt-3">
                    <div className="flex items-center gap-2">
                      <span className="surface-card inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-bg-elevated text-text-secondary">
                        <Globe className="size-3.5" />
                        Scope: {current.scope || "Global"}
                      </span>
                      {current.updated_at && (
                        <span className="text-xs text-text-muted">
                          Synced {formatDate(current.updated_at)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      disabled={isBusy || loading}
                      onClick={() => handleToggle(config)}
                      className={cn(
                        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50",
                        isEnabled ? "bg-action-success" : "bg-bg-elevated border-border"
                      )}
                    >
                      <span className="sr-only">Toggle {config.name}</span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out",
                          isEnabled ? "translate-x-5" : "translate-x-0"
                        )}
                      />
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="surface-card p-4 bg-bg-elevated/50 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-action-primary shrink-0" />
          <p className="text-xs text-text-muted">
            Device toggle mutations are protected with system administrator zero-trust RBAC and immutable telemetry audit logging.
          </p>
        </div>
      </div>
    </AuthGuard>
  );
}

