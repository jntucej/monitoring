"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Drawer as HeroDrawer } from "@heroui/react";
import {
  Megaphone,
  CalendarDays,
  FileText,
  Users,
  MapPin,
  Clock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  UserPlus,
  UserMinus,
  X,
  Inbox,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders, cn } from "@/lib/utils";
import { useTrackStudentAction } from "@/hooks/useTrackStudentAction";

export type CampusItemKind = "announcement" | "event" | "circular" | "community";

export interface CampusHubItem {
  id: string;
  kind: CampusItemKind;
  title: string;
  summary: string;
  body?: string | null;
  createdAt?: string | null;
  authorOrDept?: string | null;
  isOfficial?: boolean;
  priority?: string | null;
  eventStartsAt?: string | null;
  eventEndsAt?: string | null;
  location?: string | null;
  category?: string | null;
  capacity?: number | null;
  registrations?: number;
  isRegistered?: boolean;
  registrationStatus?: "registered" | "attended" | "cancelled" | null;
  circularNo?: string | null;
  deadline?: string | null;
  notedAt?: string | null;
  shareToken?: string | null;
  actionRequired?: boolean;
  memberCount?: number;
  isJoined?: boolean;
  isModerated?: boolean;
}

export const CAMPUS_KIND_META: Record<
  CampusItemKind,
  {
    label: string;
    Icon: typeof Megaphone;
    chip: string;
    iconWrap: string;
  }
> = {
  announcement: {
    label: "Announcement",
    Icon: Megaphone,
    chip: "bg-action-warning/15 text-action-warning",
    iconWrap: "bg-action-warning/15 text-action-warning",
  },
  event: {
    label: "Event",
    Icon: CalendarDays,
    chip: "bg-action-info/15 text-action-info",
    iconWrap: "bg-action-info/15 text-action-info",
  },
  circular: {
    label: "Circular",
    Icon: FileText,
    chip: "bg-action-primary/15 text-action-primary",
    iconWrap: "bg-action-primary/15 text-action-primary",
  },
  community: {
    label: "Community",
    Icon: Users,
    chip: "bg-action-success/15 text-action-success",
    iconWrap: "bg-action-success/15 text-action-success",
  },
};

interface SharedCircularResponse {
  success: boolean;
  data: {
    circular: {
      id: string;
      title: string;
      circular_no: string | null;
      issued_by: string | null;
      effective_date: string | null;
      deadline: string | null;
      summary: string | null;
      attachment_url: string | null;
      action_required: boolean;
      status: string;
      approved_at: string | null;
      share_token: string | null;
    };
    relays: Array<{
      relay_chain: string | null;
      target_label: string | null;
      notes: string | null;
      relayed_at: string;
      relayed_by_name: string | null;
      relayed_by_role: string | null;
    }>;
  };
}

interface CommunityPostsResponse {
  success: boolean;
  data: {
    isMember: boolean;
    myRole: string | null;
    canModerate: boolean;
    posts: Array<{
      id: string;
      title: string;
      body: string;
      status: string;
      author: string;
      isOwn: boolean;
      createdAt: string | null;
    }>;
  };
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function extractError(json: unknown, status: number): string {
  const j = json as
    | { message?: string; error?: { message?: string } | string }
    | null;
  if (typeof j?.error === "string") return j.message ?? j.error;
  if (j?.error && typeof j.error === "object" && j.error.message) return j.error.message;
  return j?.message ?? `Request failed (${status})`;
}

async function postJson(path: string, body?: unknown): Promise<Record<string, unknown> | null> {
  const res = await fetch(path, {
    method: "POST",
    headers: getAuthHeaders(),
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || (json as { success?: boolean } | null)?.success === false) {
    throw new Error(extractError(json, res.status));
  }
  return json as Record<string, unknown> | null;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </p>
      <div className="mt-0.5 text-sm font-medium text-text-primary">{children}</div>
    </div>
  );
}

export interface CampusItemDetailDrawerProps {
  item: CampusHubItem | null;
  onClose: () => void;
  onChanged?: () => void;
  onOpenCommunities?: () => void;
}

export function CampusItemDetailDrawer({
  item,
  onClose,
  onChanged,
  onOpenCommunities,
}: CampusItemDetailDrawerProps) {
  const router = useRouter();
  const isMobile = Boolean(useBreakpoint({ mobile: "(max-width: 767px)" }).mobile);
  const { track } = useTrackStudentAction();

  const [busy, setBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [registered, setRegistered] = React.useState(Boolean(item?.isRegistered));
  const [notedAt, setNotedAt] = React.useState<string | null>(item?.notedAt ?? null);
  const [joined, setJoined] = React.useState(Boolean(item?.isJoined));
  const [copied, setCopied] = React.useState(false);

  const shareUrl =
    item?.kind === "circular" && item.shareToken
      ? `/api/circulars/share/${encodeURIComponent(item.shareToken)}`
      : null;
  const share = useApiResource<SharedCircularResponse>(shareUrl);

  const postsUrl =
    item?.kind === "community"
      ? `/api/campus/communities/${encodeURIComponent(item.id)}/posts`
      : null;
  const posts = useApiResource<CommunityPostsResponse>(postsUrl);

  if (!item) return null;

  const meta = CAMPUS_KIND_META[item.kind];
  const Icon = meta.Icon;
  const shared = share.data?.data;
  const isAttended = item.registrationStatus === "attended";

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      onChanged?.();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/student/campus?tab=${item.kind}&type=${item.kind}&item=${encodeURIComponent(item.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setActionError("Could not copy the link on this device.");
    }
  };

  const register = () =>
    run(async () => {
      await postJson(`/api/campus/events/${encodeURIComponent(item.id)}/register`);
      setRegistered(true);
      track({
        category: "campus",
        label: `RSVP: ${item.title}`,
        route: "/student/campus",
        entityId: item.id,
      });
    });

  const markNoted = () =>
    run(async () => {
      await postJson(`/api/circulars/${encodeURIComponent(item.id)}/noted`, {});
      setNotedAt(new Date().toISOString());
      track({
        category: "campus",
        label: `Noted: ${item.title}`,
        route: "/student/campus",
        entityId: item.id,
      });
    });

  const toggleJoin = () =>
    run(async () => {
      await postJson(
        `/api/campus/communities/${encodeURIComponent(item.id)}/${joined ? "leave" : "join"}`,
      );
      setJoined((v) => !v);
      track({
        category: "campus",
        label: `${joined ? "Leave" : "Join"}: ${item.title}`,
        route: "/student/campus",
        entityId: item.id,
      });
    });

  return (
    <HeroDrawer
      isOpen={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <HeroDrawer.Backdrop
        isDismissable
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
      >
        <HeroDrawer.Content
          placement={isMobile ? "bottom" : "right"}
          className={cn(
            "z-50 border-border bg-bg-surface shadow-2xl",
            isMobile
              ? "h-[92dvh] max-h-[92dvh] rounded-t-2xl border-t"
              : "h-full w-full max-w-lg border-l",
          )}
        >
          <HeroDrawer.Dialog className="flex h-full flex-col outline-none">
            <HeroDrawer.Header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      meta.chip,
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {meta.label}
                  </span>
                  {item.isOfficial && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-action-success/15 px-2 py-0.5 text-[11px] font-semibold text-action-success">
                      Verified
                    </span>
                  )}
                  {item.actionRequired && item.kind === "circular" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-action-danger/15 px-2 py-0.5 text-[11px] font-semibold text-action-danger">
                      Action required
                    </span>
                  )}
                </div>
                <HeroDrawer.Heading className="text-base font-semibold leading-snug text-text-primary">
                  {item.title}
                </HeroDrawer.Heading>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
                  {item.authorOrDept && <span>Issued by {item.authorOrDept}</span>}
                  {item.createdAt && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" aria-hidden />
                      {fmtDateTime(item.createdAt)}
                    </span>
                  )}
                </div>
              </div>
              <HeroDrawer.CloseTrigger
                aria-label="Close details"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-bg-elevated hover:text-text-primary"
              >
                <X className="size-5" />
              </HeroDrawer.CloseTrigger>
            </HeroDrawer.Header>

            <HeroDrawer.Body className="flex-1 space-y-4 overflow-y-auto p-4">
              {(item.kind === "event" ||
                item.kind === "circular" ||
                item.kind === "community") && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-bg-elevated/40 p-3.5 sm:grid-cols-2">
                  {item.kind === "event" && (
                    <>
                      <Field label="Date & time">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3.5 text-action-info" aria-hidden />
                          {fmtDateTime(item.eventStartsAt)}
                        </span>
                        {item.eventEndsAt && (
                          <span className="mt-0.5 block text-xs font-normal text-text-muted">
                            Ends {fmtDateTime(item.eventEndsAt)}
                          </span>
                        )}
                      </Field>
                      <Field label="Venue">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5 text-action-primary" aria-hidden />
                          {item.location || "Campus"}
                        </span>
                      </Field>
                      <Field label="Capacity">
                        {item.capacity != null && item.capacity >= 0
                          ? `${item.registrations ?? 0} / ${item.capacity} registered`
                          : `${item.registrations ?? 0} registered`}
                      </Field>
                      <Field label="Your RSVP">
                        {isAttended
                          ? "Attended"
                          : registered
                            ? "Going"
                            : item.registrationStatus === "cancelled"
                              ? "Cancelled"
                              : "Not registered"}
                      </Field>
                    </>
                  )}

                  {item.kind === "circular" && (
                    <>
                      <Field label="Reference">
                        <span className="font-mono text-xs">{item.circularNo || "—"}</span>
                      </Field>
                      <Field label="Deadline">{fmtDate(item.deadline)}</Field>
                      <Field label="Acknowledgement">
                        {notedAt ? "Noted" : "Pending review"}
                      </Field>
                      <Field label="Action">
                        {item.actionRequired ? "Action required" : "Informational"}
                      </Field>
                    </>
                  )}

                  {item.kind === "community" && (
                    <>
                      <Field label="Membership">
                        {joined ? "Member" : "Open to join"}
                        {typeof item.memberCount === "number"
                          ? ` · ${item.memberCount} members`
                          : ""}
                      </Field>
                      <Field label="Moderation">
                        {item.isModerated ? "Moderated" : "Open"}
                      </Field>
                    </>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Details
                </h3>
                <p className="whitespace-pre-line text-sm leading-relaxed text-text-secondary">
                  {item.body || item.summary || "No further details provided."}
                </p>
              </div>

              {item.kind === "circular" && item.shareToken && (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Attachment &amp; routing
                  </h3>
                  {share.loading && !shared ? (
                    <p className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
                      Loading circular details…
                    </p>
                  ) : shared ? (
                    <>
                      {shared.circular.attachment_url ? (
                        <a
                          href={shared.circular.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-action-primary hover:underline"
                        >
                          <ExternalLink className="size-3.5" aria-hidden />
                          Open attachment
                        </a>
                      ) : (
                        <p className="text-xs text-text-muted">No attachment on this circular.</p>
                      )}
                      {shared.relays.length > 0 && (
                        <ol className="space-y-2 border-l border-border pl-3">
                          {shared.relays.map((relay, i) => (
                            <li key={`${relay.relayed_at}-${i}`} className="text-xs">
                              <p className="font-semibold text-text-primary">
                                {relay.relayed_by_name || "Authority"}
                                {relay.relayed_by_role ? ` · ${relay.relayed_by_role}` : ""}
                              </p>
                              <p className="text-text-muted">
                                {relay.target_label || relay.relay_chain || "Campus"}
                                {relay.relayed_at ? ` · ${fmtDateTime(relay.relayed_at)}` : ""}
                              </p>
                              {relay.notes && (
                                <p className="mt-0.5 text-text-secondary">{relay.notes}</p>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </>
                  ) : share.error ? (
                    <p className="text-xs text-text-muted">
                      Circular details are unavailable right now.
                    </p>
                  ) : null}
                </div>
              )}

              {item.kind === "community" && (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Recent discussions
                  </h3>
                  {posts.loading && !posts.data ? (
                    <p className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
                      Loading posts…
                    </p>
                  ) : posts.data?.data.posts.length ? (
                    <ul className="space-y-2">
                      {posts.data.data.posts.slice(0, 4).map((post) => (
                        <li
                          key={post.id}
                          className="rounded-lg border border-border bg-bg-elevated/30 p-2.5"
                        >
                          <p className="truncate text-xs font-semibold text-text-primary">
                            {post.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">{post.body}</p>
                          <p className="mt-1 text-[11px] text-text-muted">
                            {post.author}
                            {post.createdAt ? ` · ${fmtDate(post.createdAt)}` : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                      <Inbox className="size-3.5" aria-hidden />
                      No approved posts yet.
                    </p>
                  )}
                </div>
              )}

              {actionError && (
                <p role="alert" className="text-xs font-medium text-action-danger">
                  {actionError}
                </p>
              )}
            </HeroDrawer.Body>

            <HeroDrawer.Footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <Button variant="ghost" onPress={onClose}>
                Close
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                {item.kind === "announcement" && (
                  <Button variant="primary" onPress={copyLink}>
                    <Copy className="size-4" aria-hidden />
                    {copied ? "Link copied" : "Copy link"}
                  </Button>
                )}

                {item.kind === "event" && (
                  <>
                    <Button variant="secondary" onPress={() => router.push("/student/my-events")}>
                      My Events
                    </Button>
                    <Button
                      variant="primary"
                      loading={busy}
                      isDisabled={registered || isAttended || busy}
                      onPress={() => void register()}
                    >
                      <CheckCircle2 className="size-4" aria-hidden />
                      {isAttended ? "Attended" : registered ? "Registered" : "RSVP"}
                    </Button>
                  </>
                )}

                {item.kind === "circular" && (
                  <>
                    <Button variant="secondary" onPress={copyLink}>
                      <Copy className="size-4" aria-hidden />
                      {copied ? "Copied" : "Copy link"}
                    </Button>
                    <Button
                      variant="primary"
                      loading={busy}
                      isDisabled={Boolean(notedAt) || busy}
                      onPress={() => void markNoted()}
                    >
                      <CheckCircle2 className="size-4" aria-hidden />
                      {notedAt ? "Noted" : "Mark as noted"}
                    </Button>
                  </>
                )}

                {item.kind === "community" && (
                  <>
                    <Button variant="secondary" onPress={onOpenCommunities}>
                      Discussions
                    </Button>
                    <Button
                      variant={joined ? "danger" : "primary"}
                      loading={busy}
                      isDisabled={busy}
                      onPress={() => void toggleJoin()}
                    >
                      {joined ? (
                        <UserMinus className="size-4" aria-hidden />
                      ) : (
                        <UserPlus className="size-4" aria-hidden />
                      )}
                      {joined ? "Leave" : "Join"}
                    </Button>
                  </>
                )}
              </div>
            </HeroDrawer.Footer>
          </HeroDrawer.Dialog>
        </HeroDrawer.Content>
      </HeroDrawer.Backdrop>
    </HeroDrawer>
  );
}
