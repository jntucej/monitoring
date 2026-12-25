"use client";

/**
 * GroupNotificationSettings — per-group notification mode picker.
 *
 * Three modes (All messages / Highlights / Silent) + a timed-mute picker
 * (8 hours / 1 week / until I turn it back on) that persists a
 * server-authoritative mute_until. Renders as a self-contained popover so
 * the hub can mount it from the conversation header, the group info panel
 * and the row context menu.
 */

import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, Clock } from "lucide-react";
import type { GroupPrefs, HubGroup, NotificationMode } from "@/hooks/useChatHub";

const DURATIONS: { label: string; value: string }[] = [
  { label: "8 hours", value: "8h" },
  { label: "1 week", value: "1w" },
  { label: "Until I turn it back on", value: "forever" },
];

function muteUntilFor(duration: string): string | null {
  if (duration === "forever") return null; // indefinite
  const ms = duration === "8h" ? 8 * 3600_000 : 7 * 24 * 3600_000;
  return new Date(Date.now() + ms).toISOString();
}

export function GroupNotificationSettings({
  group,
  prefs,
  onChange,
  align = "right",
}: {
  group: HubGroup;
  prefs: GroupPrefs | null;
  onChange: (patch: { notification_mode?: NotificationMode; mute_until?: string | null; mention_policy?: "notify" | "silent" }) => void | Promise<void>;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState<string>(group.mute_until ? (group.mute_until > new Date().toISOString() ? "custom" : "forever") : "8h");
  const rootRef = useRef<HTMLDivElement>(null);
  const mode: NotificationMode = prefs?.notification_mode ?? group.notification_mode ?? "all";
  const mutedNow = prefs?.muted_now ?? group.muted;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const modeMeta: { key: NotificationMode; label: string; hint: string; icon: typeof Bell }[] = [
    { key: "all", label: "All messages", hint: "Notify me whenever someone sends a message.", icon: BellRing },
    { key: "highlights", label: "Highlights only", hint: "Mentions, replies to you and important announcements.", icon: Bell },
    { key: "silent", label: "Silent", hint: "No notifications. Unread counts keep updating.", icon: BellOff },
  ];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary ${
          open ? "border-action-primary/40 bg-bg-elevated text-text-primary" : "border-border-subtle text-text-secondary hover:bg-bg-elevated"
        } ${align === "left" ? "rounded-tr-none" : "rounded-tl-none"}`}
      >
        {mutedNow ? <BellOff className="h-3.5 w-3.5" /> : <BellRing className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{mutedNow ? "Muted" : mode === "all" ? "All messages" : mode === "highlights" ? "Highlights" : "Silent"}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Notifications for ${group.name}`}
          className={`absolute z-40 mt-1 w-72 rounded-xl border border-border-subtle bg-bg-surface p-3 shadow-lg ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <p className="text-xs font-semibold text-text-primary">Notifications</p>
          <p className="text-[11px] text-text-muted">{group.name}</p>

          <div className="mt-3 space-y-1" role="radiogroup" aria-label="Notification mode">
            {modeMeta.map((m) => {
              const Icon = m.icon;
              const active = mode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void onChange({ notification_mode: m.key, mute_until: m.key === "silent" ? null : null })}
                  className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary ${
                    active ? "border-action-primary/30 bg-bg-elevated" : "border-transparent hover:bg-bg-elevated/70"
                  }`}
                >
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-action-primary" : "text-text-muted"}`} />
                  <span>
                    <span className="block text-xs font-medium text-text-primary">{m.label}</span>
                    <span className="block text-[11px] leading-snug text-text-muted">{m.hint}</span>
                  </span>
                  <span
                    className={`ml-auto mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 ${
                      active ? "border-action-primary bg-action-primary" : "border-border-strong"
                    }`}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>

          <div className="mt-3 border-t border-border-subtle pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
              <Clock className="h-3 w-3" /> Mute for
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DURATIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDuration(d.value)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary ${
                    duration === d.value
                      ? "border-action-primary/40 bg-bg-elevated text-text-primary"
                      : "border-border-subtle text-text-muted hover:bg-bg-elevated"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const isSilentPref = mode === "silent";
                void onChange({
                  notification_mode: isSilentPref ? "all" : mode,
                  mute_until: duration === "forever" ? null : muteUntilFor(duration),
                });
                setOpen(false);
              }}
              className="mt-2.5 inline-flex h-8 w-full items-center justify-center rounded-lg bg-action-primary text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary"
            >
              {mutedNow ? "Unmute this group" : "Mute"}
            </button>
            <p className="mt-1.5 text-[10px] leading-snug text-text-muted">
              Muting only affects your notifications — messages and unread counts keep working, and no one else is told.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
