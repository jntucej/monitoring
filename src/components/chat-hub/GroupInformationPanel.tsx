"use client";

/**
 * GroupInformationPanel — the collapsible right-hand context panel.
 *
 * Group identity (category, description, member/online counts, announcements,
 * pinned resources) + the per-group notification settings (reuses
 * GroupNotificationSettings) + the member directory with presence dots.
 *
 * Mobile: rendered inside a bottom sheet; desktop: a 280px column that
 * collapses to a toggle.
 */

import { Bell, ChevronRight, Info, Users, X } from "lucide-react";
import { GroupAvatar } from "./ConversationSidebar";
import { GroupNotificationSettings } from "./GroupNotificationSettings";
import type { GroupMember, GroupPrefs, HubGroup, HubMessage } from "@/hooks/useChatHub";

export function GroupInformationPanel({
  group,
  members,
  prefs,
  announcements,
  onClose,
  onSetPrefs,
}: {
  group: HubGroup;
  members: GroupMember[];
  prefs: GroupPrefs | null;
  announcements: HubMessage[];
  onClose?: () => void;
  onSetPrefs: (patch: { notification_mode?: import("@/hooks/useChatHub").NotificationMode; mute_until?: string | null; mention_policy?: "notify" | "silent" }) => void;
}) {
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <header className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <GroupAvatar group={group} size={44} />
          <div>
            <h2 className="text-sm font-semibold text-text-primary">{group.name}</h2>
            <p className="text-[11px] text-text-muted">{categoryLabel(group.category)} · {members.length} members · {group.online_member_count} online</p>
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close group info" className="rounded-md p-1 text-text-muted hover:bg-bg-elevated">
            <X className="h-4 w-4" />
          </button>
        )}
      </header>

      {group.description && <p className="text-xs leading-relaxed text-text-secondary">{group.description}</p>}

      <section aria-labelledby="gip-ann">
        <h3 id="gip-ann" className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          <Info className="h-3 w-3" /> Announcements
        </h3>
        {announcements.length === 0 ? (
          <p className="mt-1.5 text-xs text-text-muted/80">No pinned announcements yet.</p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {announcements.slice(0, 5).map((a) => (
              <li key={a.id} className="rounded-lg border border-border-subtle bg-bg-base p-2 text-xs">
                <p className="line-clamp-2 text-text-secondary">{a.body}</p>
                <p className="mt-1 text-[10px] text-text-muted">{new Date(a.created_at).toLocaleDateString()}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="gip-notif">
        <div className="flex items-center justify-between">
          <h3 id="gip-notif" className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            <Bell className="h-3 w-3" /> Notifications
          </h3>
        </div>
        <div className="mt-1.5 flex justify-end">
          <GroupNotificationSettings group={group} prefs={prefs} onChange={onSetPrefs} align="right" />
        </div>
      </section>

      <section aria-labelledby="gip-members" className="flex-1">
        <h3 id="gip-members" className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          <Users className="h-3 w-3" /> Members
        </h3>
        <ul className="mt-2 space-y-0.5">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-bg-elevated/60">
              <div className="relative">
                <div className={`flex h-8 w-8 items-center justify-center rounded-full bg-bg-elevated text-[11px] font-semibold text-text-secondary ring-1 ring-border-subtle`}>
                  {initials(m.name ?? m.handle ?? "?")}
                </div>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-bg-surface ${m.online ? "bg-emerald-500" : "bg-border-strong"}`}
                  title={m.online ? "On campus" : "Away"}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-text-primary">
                  {m.name ?? m.handle}
                  {m.member_role === "owner" && <span className="ml-1.5 text-[9px] font-semibold text-amber-600 dark:text-amber-400">OWNER</span>}
                </p>
                <p className="text-[10px] capitalize text-text-muted">{m.role.replace("_", " ")}</p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-text-muted/50" aria-hidden />
            </li>
          ))}
          {members.length === 0 && <li className="px-2 py-1 text-xs text-text-muted/80">Loading members…</li>}
        </ul>
      </section>
    </div>
  );
}

function initials(name: string): string {
  return name.replace(/^(Department ·|Class ·)/i, "").trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

function categoryLabel(c: HubGroup["category"]): string {
  return c === "class" ? "Class group" : c === "department" ? "Department group" : "Global space";
}
