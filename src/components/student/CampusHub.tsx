"use client";

import React, { useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Loader2, Inbox, RefreshCw } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Tabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Communities } from "@/components/engagement/Communities";
import { UnifiedCampusCalendar } from "@/components/retention/UnifiedCampusCalendar";
import { useApiResource } from "@/hooks/useApiResource";
import { useTrackStudentAction } from "@/hooks/useTrackStudentAction";
import { cn } from "@/lib/utils";
import {
  CampusItemDetailDrawer,
  CAMPUS_KIND_META,
  type CampusHubItem,
  type CampusItemKind,
} from "@/components/student/CampusItemDetailDrawer";

type CampusTab = "all" | CampusItemKind | "calendar";

const TAB_ORDER: CampusTab[] = [
  "all",
  "announcement",
  "event",
  "circular",
  "community",
  "calendar",
];

const TAB_LABEL: Record<CampusTab, string> = {
  all: "All",
  announcement: "Announcements",
  event: "Events",
  circular: "Circulars",
  community: "Communities",
  calendar: "Calendar",
};

interface FeedAnnouncementRaw {
  id: string;
  title: string;
  message: string;
  priority: string;
  publisher: string;
  isOfficial: boolean;
  lastUpdated: string | null;
  followed: boolean;
}

interface FeedEnvelope {
  success: boolean;
  data: { announcements: FeedAnnouncementRaw[]; events: unknown[]; followedCount: number };
}

interface CampusEventRaw {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  capacity: number | null;
  registrations: number;
  isRegistered: boolean;
  registrationStatus: "registered" | "attended" | "cancelled" | null;
}

interface EventsEnvelope {
  success: boolean;
  data: { events: CampusEventRaw[] };
}

interface CircularRaw {
  id: string;
  title: string;
  circular_no: string | null;
  issued_by: string | null;
  deadline: string | null;
  summary: string | null;
  action_required: boolean;
  share_token: string | null;
  approved_at: string | null;
  noted_at: string | null;
}

interface CircularInboxEnvelope {
  success: boolean;
  data: { all: CircularRaw[] };
}

interface CommunityRaw {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  isModerated: boolean;
  memberCount: number;
  isMember: boolean;
  myRole: string | null;
  canModerate: boolean;
}

interface CommunitiesEnvelope {
  success: boolean;
  data: { communities: CommunityRaw[] };
}

function fmtWhen(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function sortTime(item: CampusHubItem): number {
  const raw = item.eventStartsAt ?? item.createdAt;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function itemMeta(item: CampusHubItem): string {
  switch (item.kind) {
    case "announcement":
      return [fmtWhen(item.createdAt), item.authorOrDept].filter(Boolean).join(" · ");
    case "event":
      return [fmtWhen(item.eventStartsAt), item.location].filter(Boolean).join(" · ");
    case "circular":
      return [
        item.circularNo ? `Ref ${item.circularNo}` : null,
        item.deadline ? `Due ${fmtDate(item.deadline)}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "community":
      return `${item.memberCount ?? 0} member${item.memberCount === 1 ? "" : "s"}${
        item.isJoined ? " · Joined" : ""
      }`;
    default:
      return "";
  }
}

function buildItems(
  feed: FeedEnvelope | null,
  events: EventsEnvelope | null,
  circulars: CircularInboxEnvelope | null,
  communities: CommunitiesEnvelope | null,
): CampusHubItem[] {
  const announcements: CampusHubItem[] = (feed?.data.announcements ?? []).map((a) => ({
    id: `ann-${a.id}`,
    kind: "announcement",
    title: a.title,
    summary: a.message,
    body: a.message,
    createdAt: a.lastUpdated,
    authorOrDept: a.publisher,
    isOfficial: a.isOfficial,
    priority: a.priority,
  }));

  const eventItems: CampusHubItem[] = (events?.data.events ?? []).map((e) => ({
    id: `evt-${e.id}`,
    kind: "event",
    title: e.title,
    summary: e.description,
    body: e.description,
    createdAt: e.startsAt,
    eventStartsAt: e.startsAt,
    eventEndsAt: e.endsAt,
    location: e.location,
    category: e.category,
    capacity: e.capacity,
    registrations: e.registrations,
    isRegistered: e.isRegistered,
    registrationStatus: e.registrationStatus,
  }));

  const circularItems: CampusHubItem[] = (circulars?.data.all ?? []).map((c) => ({
    id: `circ-${c.id}`,
    kind: "circular",
    title: c.title,
    summary: c.summary ?? "",
    body: c.summary,
    createdAt: c.approved_at,
    authorOrDept: c.issued_by,
    circularNo: c.circular_no,
    deadline: c.deadline,
    notedAt: c.noted_at,
    shareToken: c.share_token,
    actionRequired: c.action_required,
  }));

  const communityItems: CampusHubItem[] = (communities?.data.communities ?? []).map((c) => ({
    id: `com-${c.id}`,
    kind: "community",
    title: c.name,
    summary: c.description ?? "Campus community",
    body: c.description,
    memberCount: c.memberCount,
    isJoined: c.isMember,
    isModerated: c.isModerated,
  }));

  return [...announcements, ...eventItems, ...circularItems, ...communityItems];
}

function CampusItemCard({
  item,
  onOpen,
}: {
  item: CampusHubItem;
  onOpen: (item: CampusHubItem) => void;
}) {
  const meta = CAMPUS_KIND_META[item.kind];
  const Icon = meta.Icon;

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="surface-card flex w-full items-start justify-between gap-3 bg-bg-surface p-4 text-left transition-colors hover:border-action-primary/40 hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            meta.iconWrap,
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {meta.label}
            </span>
            {item.isOfficial && (
              <span className="rounded-full bg-action-success/15 px-1.5 py-0.5 text-[10px] font-semibold text-action-success">
                Verified
              </span>
            )}
            {item.actionRequired && item.kind === "circular" && (
              <span className="rounded-full bg-action-danger/15 px-1.5 py-0.5 text-[10px] font-semibold text-action-danger">
                Action
              </span>
            )}
          </div>
          <h3 className="truncate text-sm font-semibold text-text-primary">{item.title}</h3>
          {item.summary && (
            <p className="line-clamp-2 text-xs text-text-muted">{item.summary}</p>
          )}
          {itemMeta(item) && (
            <p className="truncate text-[11px] text-text-muted">{itemMeta(item)}</p>
          )}
        </div>
      </div>
      <ChevronRight className="mt-1 size-4 shrink-0 text-text-muted" aria-hidden />
    </button>
  );
}

export function CampusHub() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { track } = useTrackStudentAction();

  const feed = useApiResource<FeedEnvelope>("/api/campus/feed?filter=all");
  const events = useApiResource<EventsEnvelope>("/api/campus/events");
  const circulars = useApiResource<CircularInboxEnvelope>("/api/circulars/my-inbox");
  const communities = useApiResource<CommunitiesEnvelope>("/api/campus/communities");

  const rawTab = searchParams.get("tab");
  const activeTab: CampusTab =
    rawTab && (TAB_ORDER as string[]).includes(rawTab) ? (rawTab as CampusTab) : "all";
  const selectedId = searchParams.get("item");

  const items = useMemo(
    () =>
      buildItems(
        feed.data,
        events.data,
        circulars.data,
        communities.data,
      ),
    [feed.data, events.data, circulars.data, communities.data],
  );

  const counts = useMemo(() => {
    const base: Record<CampusItemKind, number> = {
      announcement: 0,
      event: 0,
      circular: 0,
      community: 0,
    };
    for (const item of items) base[item.kind] += 1;
    return base;
  }, [items]);

  const visibleItems = useMemo(() => {
    if (activeTab === "all") {
      return [...items].sort((a, b) => {
        const actionDelta = Number(Boolean(b.actionRequired)) - Number(Boolean(a.actionRequired));
        if (actionDelta !== 0) return actionDelta;
        return sortTime(b) - sortTime(a);
      });
    }
    if (activeTab === "calendar" || activeTab === "community") return [];
    return items.filter((i) => i.kind === activeTab);
  }, [items, activeTab]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId],
  );

  const anyLoading =
    feed.loading || events.loading || circulars.loading || communities.loading;
  const errors = [feed.error, events.error, circulars.error, communities.error].filter(
    Boolean,
  ) as string[];

  const updateParams = useCallback(
    (tab: CampusTab, type: CampusItemKind | null, itemId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (tab === "all") params.delete("tab");
      else params.set("tab", tab);
      if (type && itemId) {
        params.set("type", type);
        params.set("item", itemId);
      } else {
        params.delete("type");
        params.delete("item");
      }
      const qs = params.toString();
      router.replace(qs ? `/student/campus?${qs}` : "/student/campus", { scroll: false });
    },
    [router, searchParams],
  );

  const openItem = useCallback(
    (item: CampusHubItem) => {
      track({
        category: "campus",
        label: item.title,
        detail: `${item.kind.toUpperCase()} · ${item.summary}`,
        route: "/student/campus",
        entityId: item.id,
      });
      updateParams(activeTab, item.kind, item.id);
    },
    [activeTab, track, updateParams],
  );

  const refreshAll = useCallback(() => {
    void feed.refresh();
    void events.refresh();
    void circulars.refresh();
    void communities.refresh();
  }, [feed, events, circulars, communities]);

  const tabLabel = (tab: CampusTab): string => {
    if (tab === "all") return `${TAB_LABEL.all} (${items.length})`;
    if (tab === "calendar") return TAB_LABEL.calendar;
    return `${TAB_LABEL[tab]} (${counts[tab]})`;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-3 sm:p-4">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-primary">Campus Hub</h1>
        <p className="text-sm text-text-muted">
          Announcements, events, circulars, and communities — open any item for full
          details and actions.
        </p>
      </div>

      <ContextSituationBar
        roleLabel="Student"
        purpose="Explore campus social feeds, community groups, club notices, and event highlights"
        contextLabel="Campus Community"
        statusSummary="Stay connected with campus buzz, community activities, and student announcements."
        why="Engage with campus peer groups, join club initiatives, and discover upcoming collegiate events."
        primaryAction={{ label: "My Events", href: "/student/my-events" }}
        secondaryAction={{ label: "Campus Calendar", href: "/student/calendar" }}
      />

      <Tabs
        value={activeTab}
        onValueChange={(value) => updateParams(value as CampusTab, null, null)}
      >
        <Tabs.List className="w-full overflow-x-auto">
          {TAB_ORDER.map((tab) => (
            <Tabs.Tab key={tab} value={tab} className="shrink-0">
              {tabLabel(tab)}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>

      {activeTab === "calendar" ? (
        <UnifiedCampusCalendar />
      ) : activeTab === "community" ? (
        <Communities />
      ) : anyLoading && items.length === 0 ? (
        <div
          className="surface-card flex items-center justify-center gap-2 bg-bg-surface py-12 text-sm text-text-muted"
          role="status"
        >
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Loading campus updates…
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-2 bg-bg-surface py-12 text-center text-text-muted">
          <Inbox className="size-6 opacity-50" aria-hidden />
          <p className="text-sm">No items in this category yet.</p>
          {errors.length > 0 && (
            <p className="text-xs">Some sources could not load ({errors.length}).</p>
          )}
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {activeTab !== "all" && (
              <Button size="sm" variant="secondary" onPress={() => updateParams("all", null, null)}>
                Show all updates
              </Button>
            )}
            <Button size="sm" variant="ghost" onPress={refreshAll}>
              <RefreshCw className="size-3.5" aria-hidden />
              Retry
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => (
            <CampusItemCard key={item.id} item={item} onOpen={openItem} />
          ))}
        </div>
      )}

      <CampusItemDetailDrawer
        key={selectedItem?.id ?? "none"}
        item={selectedItem}
        onClose={() => updateParams(activeTab, null, null)}
        onChanged={refreshAll}
        onOpenCommunities={() => updateParams("community", null, null)}
      />
    </div>
  );
}
