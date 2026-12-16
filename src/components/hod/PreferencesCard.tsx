"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

/**
 * HOD self-opt-in for absence-with-leave alerts.
 *
 * The toggle lives at facilities[CAMPUS].config.hod_leave_alert_enabled
 * (admin-controlled). This card lets the HOD SEE the current state and,
 * when the admin has enabled the channel, confirm their own opt-in
 * (per-HOD row in `hod_alert_prefs`, default off).
 */
export function PreferencesCard() {
  const [channelOn, setChannelOn] = useState<boolean>(false);
  const [myOptIn, setMyOptIn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/hod/preferences/channel", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setChannelOn(j?.data?.enabled === true || j?.enabled === true))
      .catch(() => setChannelOn(false));

    fetch("/api/hod/preferences", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const v = j?.data?.leaveAlerts ?? j?.leaveAlerts;
        setMyOptIn(typeof v === "boolean" ? v : false);
      })
      .catch(() => setMyOptIn(false));

    setLoaded(true);
  }, []);

  const toggle = async () => {
    if (myOptIn === null) return;
    const next = !myOptIn;
    setSaving(true);
    try {
      await fetch("/api/hod/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ leaveAlerts: next }),
      });
      setMyOptIn(next);
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <div className="h-5 w-40 animate-pulse rounded bg-bg-elevated" />
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-bg-elevated p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          <Bell className="w-4 h-4 mt-0.5 text-text-muted shrink-0" />
          <div>
            <div className="text-sm font-semibold text-text-primary">Absence alerts</div>
            <p className="text-xs text-text-muted mt-0.5">
              Get alerted when a student in your department is marked absent on a day covered by approved hostel leave.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={myOptIn === true}
          onClick={toggle}
          disabled={myOptIn === null || saving || !channelOn}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 ${
            myOptIn ? "bg-action-success" : "bg-bg-elevated"
          }`}
          aria-label="Toggle absence alerts"
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
              myOptIn ? "translate-x-4" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>
      {!channelOn && (
        <p className="text-[11px] text-text-muted mt-2">
          This channel is disabled at the admin level. Ask your admin to enable HOD absence alerts.
        </p>
      )}
    </section>
  );
}
