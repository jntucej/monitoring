"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import {
  Power,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Timer,
  Info,
  Thermometer,
  Cpu,
  HardDrive,
  Gauge,
} from "lucide-react";

interface S5Config {
  enabled: boolean;
  poweroff_time: string;
  rtc_wake_time: string;
  preflight_time?: string;
  updated_at: string | null;
}

interface S5Live {
  worker_heartbeat_age_s: number | null;
  open_sos_count: number;
}

function timeMinus(hhmm: string, deltaMin: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (h * 60 + m - deltaMin + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function S5PowerScheduleInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "sysadmin") as string;

  const { data, loading, error, refresh } = useApiResource<{
    success: boolean;
    data: { config: S5Config; live: S5Live };
  }>("/api/sysadmin/s5-power-schedule", { ttlMs: 30_000 });

  // Prometheus thermal/resource data via the infrastructure endpoint
  const infra = useApiResource<{
    success: boolean;
    data: { prometheus?: { reachable: boolean; cpuPercent: number | null; memoryPercent: number | null; diskPercent: number | null; cpuTempC: number | null; nvmeTempC: number | null } };
  }>("/api/sysadmin/infrastructure", { ttlMs: 60_000 });

  const prom = infra.data?.data?.prometheus;

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [form, setForm] = useState<S5Config | null>(null);
  useEffect(() => {
    if (data?.data?.config) setForm(data.data.config);
  }, [data]);

  const saveConfig = useCallback(async () => {
    if (!form) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const token = localStorage.getItem("gate_token") ?? "";
      const res = await fetch("/api/sysadmin/s5-power-schedule", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          enabled: form.enabled,
          poweroff_time: form.poweroff_time,
          rtc_wake_time: form.rtc_wake_time,
        }),
      });
      const json = await res.json();
      if (json.data?.saved || json.success === true) {
        setStatusMsg({
          type: "success",
          text: `Saved. Power-off ${json.data?.poweroff_time ?? form.poweroff_time}, RTC wake ${json.data?.rtc_wake_time ?? form.rtc_wake_time}. A host deploy is required for the systemd timers to follow.`,
        });
        clearCache();
        refresh();
      } else {
        setStatusMsg({ type: "error", text: json.error?.message ?? "Save failed." });
      }
    } catch {
      setStatusMsg({ type: "error", text: "Network error saving schedule." });
    } finally {
      setSaving(false);
    }
  }, [form, refresh]);

  const config = data?.data?.config ?? form;
  const live = data?.data?.live;

  const hbOk = live?.worker_heartbeat_age_s == null || live.worker_heartbeat_age_s < 1200;
  const sosOk = (live?.open_sos_count ?? 0) === 0;

  return (
    <div className="space-y-6">
      <DrillDownNav
        links={[
          { href: "/sysadmin", label: "Sysadmin", desc: "Command center" },
          { href: "/sysadmin/scheduled-jobs", label: "Scheduled Jobs", desc: "Worker heartbeats" },
          { href: "/sysadmin/backup", label: "Backup", desc: "Backup & maintenance" },
        ]}
        title="Navigate"
      />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
            <Power size={22} /> S5 Auto Power Schedule
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Nightly power-off / RTC wake chain. Fail-closed: any gate failure keeps the host up.
          </p>
        </div>
        <button
          onClick={() => { clearCache(); refresh(); }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface text-text-primary text-sm hover:bg-surface-hover transition-colors"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {loading && !data && <PageLoading />}

      {statusMsg && (
        <div
          className={`px-4 py-3 rounded-lg text-sm flex items-center gap-2 ${
            statusMsg.type === "success"
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
              : "bg-red-500/10 text-red-400 border border-red-500/30"
          }`}
        >
          {statusMsg.type === "success" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          {statusMsg.text}
        </div>
      )}

      {/* Config form */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
        <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
          <Clock size={16} /> Schedule Settings
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs text-text-muted">Auto power off</span>
            <select
              value={form?.enabled ? "true" : "false"}
              onChange={(e) => setForm((f) => f ? { ...f, enabled: e.target.value === "true" } : f)}
              className="mt-1 w-full px-3 py-2 rounded-lg bg-bg-base text-text-primary text-sm border border-border focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="true">Yes — nightly</option>
              <option value="false">No — 24/7</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-text-muted">Power-off time (IST)</span>
            <input
              type="time"
              value={form?.poweroff_time ?? "23:00"}
              onChange={(e) => setForm((f) => f ? { ...f, poweroff_time: e.target.value } : f)}
              className="mt-1 w-full px-3 py-2 rounded-lg bg-bg-base text-text-primary text-sm border border-border focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </label>
          <label className="block">
            <span className="text-xs text-text-muted">RTC wake time (IST)</span>
            <input
              type="time"
              value={form?.rtc_wake_time ?? "04:00"}
              onChange={(e) => setForm((f) => f ? { ...f, rtc_wake_time: e.target.value } : f)}
              className="mt-1 w-full px-3 py-2 rounded-lg bg-bg-base text-text-primary text-sm border border-border focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </label>
          <div className="flex items-end">
            <button
              onClick={saveConfig}
              disabled={saving || !form}
              className="w-full px-4 py-2 rounded-lg bg-blue-600 text-text-primary text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
        <p className="text-xs text-text-muted flex items-start gap-1.5">
          <Info size={13} className="shrink-0 mt-0.5" />
          Preflight runs 15 min before power-off ({form?.poweroff_time ?? "23:00"} →{" "}
          {form ? timeMinus(form.poweroff_time, 15) : "22:45"} IST).
          The saved config is the intent; systemd timer updates require a host deploy (run{" "}
          <code className="px-1 rounded bg-bg-base/50">deploy.sh</code> after saving).
        </p>
      </section>

      {/* Live DB state */}
      {live && (
        <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <ShieldCheck size={16} /> Live Gate Inputs (DB-observable)
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`px-4 py-3 rounded-lg border text-xs space-y-1 ${
                hbOk
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-red-500/40 bg-red-500/5"
              }`}
            >
              <div className="flex items-center gap-1.5">
                {hbOk ? (
                  <CheckCircle2 size={14} className="text-emerald-400" />
                ) : (
                  <AlertTriangle size={14} className="text-red-400" />
                )}
                <span className="text-text-primary font-medium">Worker heartbeats</span>
              </div>
              <div className="text-text-muted">
                {live.worker_heartbeat_age_s == null
                  ? "no heartbeat data"
                  : `${Math.round(live.worker_heartbeat_age_s / 60)} min old (threshold: 20 min)`}
              </div>
            </div>
            <div
              className={`px-4 py-3 rounded-lg border text-xs space-y-1 ${
                sosOk
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-red-500/40 bg-red-500/5"
              }`}
            >
              <div className="flex items-center gap-1.5">
                {sosOk ? (
                  <CheckCircle2 size={14} className="text-emerald-400" />
                ) : (
                  <AlertTriangle size={14} className="text-red-400" />
                )}
                <span className="text-text-primary font-medium">Open SOS incidents</span>
              </div>
              <div className="text-text-muted">
                {live.open_sos_count} open {live.open_sos_count === 0 ? "— clear" : "— S5 will be blocked until resolved"}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Thermal & resource consumption (Prometheus) */}
      {prom && (
        <section className="bg-surface rounded-xl border border-border p-5 space-y-4">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <Gauge size={16} /> Resource Consumption & Thermal
            {!prom.reachable && (
              <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-400">
                Prometheus unreachable
              </span>
            )}
          </h2>
          {prom.reachable && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <ResourceCard
                  icon={<Thermometer size={16} />}
                  label="CPU Package Temp"
                  value={prom.cpuTempC != null ? `${prom.cpuTempC.toFixed(1)}°C` : "—"}
                  ok={prom.cpuTempC == null || prom.cpuTempC < 75}
                />
                <ResourceCard
                  icon={<HardDrive size={16} />}
                  label="NVMe Temp"
                  value={prom.nvmeTempC != null ? `${prom.nvmeTempC.toFixed(1)}°C` : "—"}
                  ok={prom.nvmeTempC == null || prom.nvmeTempC < 70}
                />
                <ResourceCard
                  icon={<Cpu size={16} />}
                  label="Host CPU Usage"
                  value={prom.cpuPercent != null ? `${Math.round(prom.cpuPercent)}%` : "—"}
                  ok={prom.cpuPercent == null || prom.cpuPercent < 80}
                />
                <ResourceCard
                  icon={<Gauge size={16} />}
                  label="Memory / Disk"
                  value={
                    prom.memoryPercent != null && prom.diskPercent != null
                      ? `${Math.round(prom.memoryPercent)}% / ${Math.round(prom.diskPercent)}%`
                      : "—"
                  }
                  ok={
                    (prom.memoryPercent == null || prom.memoryPercent < 85) &&
                    (prom.diskPercent == null || prom.diskPercent < 85)
                  }
                />
              </div>
              <p className="text-xs text-text-muted">
                CPU &gt;75°C or &gt;90°C (critical) / NVMe &gt;70°C triggers Prometheus thermal alerts
                (<code className="px-1 rounded bg-bg-base/50">host_cpu_temp_high</code>,{" "}
                <code className="px-1 rounded bg-bg-base/50">nvme_temp_high</code>).
                During the S5 window, a hot box is at risk — the 23:00 poweroff is fail-closed and
                will keep the host up if any gate fails.
              </p>
            </>
          )}
        </section>
      )}

      {/* Chain */}
      <section className="bg-surface rounded-xl border border-border p-5 space-y-3">
        <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
          <Timer size={16} /> Nightly Chain
        </h2>
        <div className="flex items-center gap-2 text-xs text-text-muted flex-wrap">
          <ChainStep
            label={`${config ? timeMinus(config.poweroff_time, 15) : "22:45"} preflight`}
            desc="backup sha, locks, SOS, heartbeats, disk"
            ok={sosOk && hbOk}
          />
          <span>→</span>
          <ChainStep
            label={`${config?.poweroff_time ?? "23:00"} poweroff`}
            desc="S5 only if marker + all gates pass"
            ok={sosOk && hbOk}
          />
          <span>→</span>
          <ChainStep
            label={`${config?.rtc_wake_time ?? "04:00"} RTC wake`}
            desc="CMOS alarm fires"
          />
          <span>→</span>
          <ChainStep label="04:05 rearm" desc="arms next night's alarm" />
          <span>→</span>
          <ChainStep label="+10 min post-boot" desc="verifies wake, re-arms if needed" />
        </div>
      </section>
    </div>
  );
}

function ResourceCard({
  icon,
  label,
  value,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div
      className={`px-4 py-3 rounded-lg border text-xs space-y-1 ${
        ok
          ? "border-emerald-500/30 bg-emerald-500/5"
          : "border-amber-500/40 bg-amber-500/10"
      }`}
    >
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="text-text-primary font-medium">{label}</span>
      </div>
      <div className="text-lg text-text-primary font-mono">{value}</div>
    </div>
  );
}

function ChainStep({ label, desc, ok }: { label: string; desc: string; ok?: boolean }) {
  return (
    <div
      className={`px-3 py-2 rounded-lg border space-y-0.5 ${
        ok === undefined
          ? "border-border bg-bg-base"
          : ok
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-amber-500/40 bg-amber-500/10"
      }`}
    >
      <div className="text-text-primary font-medium">{label}</div>
      <div className="text-text-muted">{desc}</div>
    </div>
  );
}

export default function S5PowerSchedulePage() {
  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <S5PowerScheduleInner />
      </Suspense>
    </AuthGuard>
  );
}
