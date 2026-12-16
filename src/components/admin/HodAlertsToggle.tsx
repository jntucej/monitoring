"use client";

import { useEffect, useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

/**
 * Admin toggle for the HOD absence-with-leave alert.
 *
 * OFF by default: when a student is marked absent on a leave-covered day the
 * HOD gets no alert. Opting in turns on the in-app `absence.leave_covered`
 * notification for the class's HOD. Parent/guardian notification is
 * unconditional (always sent) — this toggle gates only the HOD side.
 */
export function HodAlertsToggle() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/hod-alerts", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success !== false && typeof j?.data?.enabled === "boolean") setEnabled(j.data.enabled);
        else if (typeof j?.enabled === "boolean") setEnabled(j.enabled);
        else setEnabled(false);
      })
      .catch(() => setEnabled(false));
  }, []);

  const toggle = async () => {
    if (enabled === null) return;
    const next = !enabled;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/hod-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ enabled: next }),
      });
      if (res.ok) setEnabled(next);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-2 min-w-0">
        <Bell className="w-4 h-4 mt-0.5 text-text-muted shrink-0" />
        <div>
          <div className="text-sm font-medium text-text-primary">HOD absence alerts</div>
          <p className="text-xs text-text-muted mt-0.5">
            Notify the HOD when one of their class's students is marked absent on a day covered by an approved hostel leave.
            Parent/guardian alerts are always sent. Off by default.
          </p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled === true}
        onClick={toggle}
        disabled={enabled === null || saving}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 ${
          enabled ? "bg-action-success" : "bg-bg-elevated"
        }`}
        aria-label="Toggle HOD absence alerts"
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
            enabled ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
        {saving && <Loader2 className="w-3 h-3 absolute -right-4 animate-spin text-text-muted" />}
      </button>
    </div>
  );
}
