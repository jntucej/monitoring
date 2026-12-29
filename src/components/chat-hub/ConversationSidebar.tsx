"use client";

/**
 * ConversationSidebar — left panel of the Student Communication Hub.
 *
 * Search + three category sections (Class Groups / Department Groups /
 * Global Student Chat) with per-row: avatar, name, last-message preview,
 * timestamp, unread badge, muted icon, and active state. Mobile: renders
 * the conversation list full-width; the hub decides when to show the
 * conversation screen instead.
 */

import { useMemo } from "react";
import { BellOff, BookOpen, Globe, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@heroui/react";
import type { HubGroup, NotificationMode } from "@/hooks/useChatHub";
import { GroupNotificationSettings } from "@/components/chat-hub/GroupNotificationSettings";

const CATEGORY_META: Record<
  HubGroup["category"],
  { label: string; icon: typeof BookOpen; tint: string; ring: string }
> = {
  class: {
    label: "Class Groups",
    icon: BookOpen,
    tint: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    ring: "ring-emerald-500/20",
  },
  department: {
    label: "Department Groups",
    icon: Users,
    tint: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
    ring: "ring-sky-500/20",
  },
  global: {
    label: "Global Student Chat",
    icon: Globe,
    tint: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    ring: "ring-amber-500/20",
  },
};

function initialsOf(name: string): string {
  const parts = name.replace(/^(Department ·|Class ·)/i, "").trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "G";
}

export function GroupAvatar({ group, size = 40 }: { group: HubGroup; size?: number }) {
  const meta = CATEGORY_META[group.category];
  return (
    <Avatar.Root
      className={
        "relative shrink-0 flex items-center justify-center rounded-full ring-1 " +
        `${meta.tint} ${meta.ring}`
      }
      size="sm"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Avatar.Image alt="" style={{ width: size * 0.45, height: size * 0.45 }} />
      <Avatar.Fallback className="text-[11px] font-semibold">
        {initialsOf(group.name)}
      </Avatar.Fallback>
      <span
        className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-bg-surface pl-0.5 pr-1 text-[9px] font-semibold text-text-secondary ring-1 ring-border-subtle"
        title={`${group.member_count} members`}
      >
        {group.member_count > 0 ? `${group.member_count}` : ""}
      </span>
      {group.online_member_count > 0 && (
        <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full ring-2 ring-bg-surface bg-emerald-500" title={`Online · ${group.online_member_count}`} aria-hidden />
      )}
    </Avatar.Root>
  );
}

function timeLabel(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function ConversationSidebar({
  groups,
  activeSlug,
  loading,
  loadError,
  search,
  onSearch,
  onSelect,
  onRetry,
  onSetPrefs,
}: {
  groups: HubGroup[];
  activeSlug: string | null;
  loading: boolean;
  loadError: string | null;
  search: string;
  onSearch: (s: string) => void;
  onSelect: (slug: string) => void;
  onRetry: () => void;
  onSetPrefs?: (patch: {
    notification_mode?: NotificationMode;
    mute_until?: string | null;
    mention_policy?: "notify" | "silent";
  }) => void;
}) {
  const byCategory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? groups.filter((g) => g.name.toLowerCase().includes(q) || (g.last_message_preview ?? "").toLowerCase().includes(q))
      : groups;
    return {
      class: filtered.filter((g) => g.category === "class"),
      department: filtered.filter((g) => g.category === "department"),
      global: filtered.filter((g) => g.category === "global"),
    };
  }, [groups, search]);

  const totalUnread = useMemo(() => groups.reduce((n, g) => n + (g.unread_count ?? 0), 0), [groups]);

  function Section({ category, items }: { category: keyof typeof CATEGORY_META; items: HubGroup[] }) {
    const meta = CATEGORY_META[category];
    return (
      <section className="space-y-1" aria-label={meta.label}>
        <Badge
          variant="entry"
          className="px-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5"
        >
          {meta.label}
        </Badge>
        {items.length === 0 ? (
          <p className="px-1 py-1 text-xs text-text-muted/80">
            {search ? "No matches." : "No groups in this section yet."}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {items.map((g) => {
              const active = g.slug === activeSlug;
              return (
                <li key={g.slug}>
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={() => onSelect(g.slug)}
                    aria-current={active ? "true" : undefined}
                    className={
                      "group relative flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 " +
                      (active ? "bg-bg-elevated" : "hover:bg-bg-elevated/60")
                    }
                  >
                    <GroupAvatar group={g} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate text-[13px] font-medium ${active ? "text-text-primary" : "text-text-secondary group-hover:text-text-primary"}`}>
                          {g.name}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-[10px] text-text-muted">
                          {g.muted && <BellOff className="h-3 w-3" aria-label="Muted" />}
                          {timeLabel(g.last_message_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-text-muted">
                          {g.unread_count > 0 ? "" : "— "}
                          {g.last_message_preview ?? "No messages yet"}
                        </span>
                        {g.unread_count > 0 && (
                          <Badge variant="entry" className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums text-white">
                            {g.unread_count > 99 ? "99+" : g.unread_count}
                          </Badge>
                        )}
                      </span>
                    </span>
                  </Button>

                  {onSetPrefs && (
                    <GroupNotificationSettings group={g} prefs={null} onChange={(p) => void onSetPrefs(p)} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      <header className="flex items-center justify-between gap-2 px-1">
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight text-text-primary">Communication</h1>
          <p className="text-[11px] text-text-muted">
            {totalUnread > 0 ? `${totalUnread} unread across your groups` : "All caught up"}
          </p>
        </div>
      </header>

      <div role="search" className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
        <Input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search groups and messages"
          aria-label="Search groups and messages"
          className="w-full rounded-lg border border-border-subtle bg-bg-base py-2 pl-8 pr-3 text-[13px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action-primary"
        />
      </div>

      <div className="custom-scrollbar -mr-1 flex-1 space-y-4 overflow-y-auto px-1 pb-safe">
        {loading ? (
          <div className="space-y-3 px-2 pt-1" aria-busy="true" aria-label="Loading groups">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-2.5">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-2.5 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-lg border border-border-subtle bg-bg-base p-3 text-xs text-text-secondary">
            <p>{loadError}</p>
            <Button variant="ghost" size="sm" type="button" onClick={onRetry} className="mt-2">
              Retry
            </Button>
          </div>
        ) : (
          <>
            <Section category="class" items={byCategory.class} />
            <Section category="department" items={byCategory.department} />
            <Section category="global" items={byCategory.global} />
            {groups.length === 0 && !search && (
              <div className="rounded-lg border border-dashed border-border-subtle bg-bg-base p-6 text-center">
                <Users className="mx-auto h-5 w-5 text-text-muted" />
                <p className="mt-2 text-xs font-medium text-text-secondary">No groups yet</p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  Your class, department and global spaces appear here as they are provisioned.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
