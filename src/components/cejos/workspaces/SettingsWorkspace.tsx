"use client";

import { Settings, Moon, Sun, Bell, Globe, User, Cpu } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cejosAdapter } from "@/lib/cejos/api";

const THEME_KEY = "cejos:theme";
const NOTIF_KEY = "cejos:notifications";

function dispatchTheme(theme: "dark" | "light") {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(
    new CustomEvent<"dark" | "light">("cejos:theme", { detail: theme })
  );
}

export default function SettingsWorkspace() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [notifications, setNotifications] = useState<Record<string, boolean>>({
    "Mission completed": true,
    "Mission failed": true,
    "Approval required": true,
    "Worker timeout": false,
  });

  useEffect(() => {
    let stored: "dark" | "light" = "light";
    let storedNotifs: Record<string, boolean> | null = null;
    try {
      const t = window.localStorage.getItem(THEME_KEY);
      if (t === "light" || t === "dark") stored = t;
      const n = window.localStorage.getItem(NOTIF_KEY);
      if (n) storedNotifs = JSON.parse(n);
    } catch {
      /* ignore */
    }
    setTheme(stored);
    if (storedNotifs) setNotifications(storedNotifs);
  }, []);

  const changeTheme = useCallback((next: "dark" | "light") => {
    setTheme(next);
    dispatchTheme(next);
  }, []);

  const toggleNotification = (key: string, value: boolean) => {
    const next = { ...notifications, [key]: value };
    setNotifications(next);
    try {
      window.localStorage.setItem(NOTIF_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const mode = cejosAdapter.mode;

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-foreground">Settings</h1>
        <p className="text-xs text-muted mt-0.5">
          Application preferences and operator configuration
        </p>
      </div>

      <div className="space-y-4 max-w-lg">
        {/* Appearance */}
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center gap-2 mb-3">
            <Moon className="size-4 text-teal" />
            <h3 className="text-sm font-semibold text-foreground">Appearance</h3>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-foreground/80">Theme</p>
              <p className="text-[10px] text-muted">
                Applied to the CEJ OS shell only
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-background border border-border p-1">
              <button
                onClick={() => changeTheme("dark")}
                aria-pressed={theme === "dark"}
                className={`flex items-center gap-1 rounded px-3 py-1 text-xs transition-colors ${
                  theme === "dark"
                    ? "bg-surface-2 text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Moon className="size-3" />
                Dark
              </button>
              <button
                onClick={() => changeTheme("light")}
                aria-pressed={theme === "light"}
                className={`flex items-center gap-1 rounded px-3 py-1 text-xs transition-colors ${
                  theme === "light"
                    ? "bg-surface-2 text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Sun className="size-3" />
                Light
              </button>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center gap-2 mb-3">
            <Bell className="size-4 text-teal" />
            <h3 className="text-sm font-semibold text-foreground">
              Notifications
            </h3>
          </div>
          <div className="space-y-2.5">
            {Object.entries(notifications).map(([label, enabled]) => (
              <div key={label} className="flex items-center justify-between">
                <span className="text-xs text-foreground/80">{label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Toggle ${label} notification`}
                  onClick={() => toggleNotification(label, !enabled)}
                  className={`relative w-9 h-5 rounded-full transition-colors ${
                    enabled ? "bg-teal/30" : "bg-surface-2 border border-border"
                  }`}
                >
                  <div
                    className={`absolute top-0.5 size-4 rounded-full bg-foreground/80 transition-all ${
                      enabled ? "left-[1.125rem]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-muted mt-2">
            Preferences are stored in this browser. No global notification
            settings exist on the backend yet.
          </p>
        </div>

        {/* Data source */}
        <div
          className={`rounded-xl border p-4 ${
            mode === "mock" ? "border-amber/20 bg-amber/5" : "border-emerald/20 bg-emerald/5"
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            <Globe
              className={`size-4 ${mode === "mock" ? "text-amber" : "text-emerald"}`}
            />
            <h3 className="text-sm font-semibold text-foreground">Data Source</h3>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                mode === "mock"
                  ? "bg-amber/10 border-amber/20 text-amber"
                  : "bg-emerald/10 border-emerald/20 text-emerald"
              }`}
            >
              {mode === "mock" ? "MOCK MODE" : "LIVE MODE"}
            </span>
            <p className="text-[11px] text-foreground/70">
              {mode === "mock"
                ? "All data is simulated in-browser. No live backend connection active."
                : "Data comes from the real monitoring APIs. Capabilities without a backing endpoint show an explicit not-available state."}
            </p>
          </div>
        </div>

        {/* Operator */}
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center gap-2 mb-3">
            <User className="size-4 text-teal" />
            <h3 className="text-sm font-semibold text-foreground">Operator</h3>
          </div>
          <p className="text-[11px] text-foreground/70">
            This console runs under your authenticated session. Sign in through
            the monitoring app to see your identity here — the CEJ OS shell
            inherits the parent authentication, it does not store its own.
          </p>
          <div className="flex items-center gap-2 mt-2">
            <Cpu className="size-3.5 text-muted" />
            <span className="text-[10px] text-muted">Session-driven · no local operator record</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center gap-2 mb-3">
            <Settings className="size-4 text-teal" />
            <h3 className="text-sm font-semibold text-foreground">Adapter</h3>
          </div>
          <p className="text-[11px] text-foreground/70">
            All CEJ OS data flows through a single adapter. The mode is fixed at
            build time via <code className="font-mono">NEXT_PUBLIC_CEJOS_MODE</code>{" "}
            and never falls back from live to mock on failure.
          </p>
        </div>
      </div>
    </div>
  );
}
