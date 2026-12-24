"use client";

/**
 * Part 2 — /supervisor/shift/live : central live post-occupancy board.
 *
 * Renders the server-computed occupancy board (security_posts +
 * shift_post_assignments + pending handovers + verified GPS presence) with a
 * KPI strip, filter toolbar, and occupancy cards whose elapsed timers count
 * down from the server-recorded start timestamp (the start time is never
 * rewritten). All data is real; empty states are explicit.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { useUIStore } from "@/stores/uiStore";
import { QrCode, ArrowRight, History, Radio, AlertTriangle, User } from "lucide-react";
import { ListSkeleton } from "../_shared/ListSkeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  KpiStat,
  POST_STATE_META,
  formatElapsed,
  useElapsedTimer,
  useQrScanner,
} from "@/components/supervisor/ShiftOpsPrimitives";
import { QrCode, History, Radio, AlertTriangle, User } from "lucide-react";

interface OccupancyPost {
  postId: string;
  code: string;
  name: string;
  locationName: string | null;
  kind: string;
  minGuards: number;
  maxGuards: number;
  holderId: string | null;
  holderName: string | null;
  holderRole: string | null;
  holderPhoto: string | null;
  dutyStartedAt: string | null;
  scheduledEndAt: string | null;
  lastCheckedInAt: string | null;
  lastVerifiedPresenceAt: string | null;
  incomingOperatorId: string | null;
  incomingOperatorName: string | null;
  state:
    | "available"
    | "assigned"
    | "awaiting_arrival"
    | "occupied"
    | "handover_pending"
    | "overdue"
    | "uncovered"
    | "temporarily_unavailable";
  elapsedSec: number | null;
  remainingSec: number | null;
}

interface ShiftLiveResponse {
  data: {
    occupancy: {
      posts: OccupancyPost[];
      stats: {
        totalPosts: number;
        occupied: number;
        available: number;
        uncovered: number;
        activeOperators: number;
        pendingHandovers: number;
        overdueDuties: number;
        needsAttention: number;
      };
      generatedAt: string;
    };
  };
}

function OccupancyCard({ post }: { post: OccupancyPost }) {
  const meta = POST_STATE_META[post.state];
  const tick = useElapsedTimer(post.dutyStartedAt);
  const addToast = useUIStore((s) => s.success);

  const elapsed =
    tick != null
      ? Math.min(tick, post.remainingSec != null ? (post.elapsedSec ?? 0) + tick - (post.elapsedSec ?? 0) : tick)
      : post.elapsedSec;

  return (
    <div className={`surface-card relative flex flex-col gap-2 bg-bg-surface p-4 ${meta.ring ?? ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-text-primary">{post.name}</p>
          <p className="text-[10px] text-text-muted">
            {post.code} · {post.locationName ?? "no location"} · {post.kind}
          </p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}>
          <span className={`size-1.5 rounded-full ${meta.dot}`} />
          {meta.label}
        </span>
      </div>

      {post.holderName ? (
        <div className="flex items-center gap-2">
          {post.holderPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.holderPhoto} alt="" className="size-7 rounded-full object-cover" />
          ) : (
            <span className="flex size-7 items-center justify-center rounded-full bg-bg-elevated">
              <User className="size-3.5 text-text-muted" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-text-primary">{post.holderName}</p>
            <p className="text-[10px] text-text-muted">
              {post.holderRole ?? "—"} · started{" "}
              {post.dutyStartedAt
                ? new Date(post.dutyStartedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
                : "—"}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-text-muted">No holder — post {post.state === "uncovered" ? "uncovered" : "open"}.</p>
      )}

      <div className="flex items-center justify-between text-[10px] text-text-muted">
        <span>
          Elapsed <b className="text-text-primary">{formatElapsed(elapsed)}</b>
        </span>
        {post.remainingSec != null && (
          <span>
            Remaining <b className="text-text-primary">{formatElapsed(post.remainingSec)}</b>
          </span>
        )}
      </div>

      {post.incomingOperatorName && (
        <div className="rounded-lg bg-violet-500/10 px-2 py-1 text-[10px] text-violet-600">
          Incoming: {post.incomingOperatorName} (handover pending)
        </div>
      )}

      <div className="mt-auto flex items-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={async () => {
            const res = await fetch(`/api/supervisor/shift/handover`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "create_challenge",
                post_id: post.postId,
              }),
            });
            const j = await res.json().catch(() => ({}));
            if (res.ok && j.data) {
              addToast(`Handover challenge ready for ${post.code} (5 min)`);
              window.open(`/supervisor/shift/handover?qr=${encodeURIComponent(j.data.token)}`, "_blank");
            } else {
              addToast(j.error ?? "Could not start handover", "error");
            }
          }}
          className="inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md bg-action-primary px-2 text-[11px] font-semibold text-white transition hover:bg-action-primary/90 disabled:opacity-40"
          disabled={!post.holderId}
        >
          <QrCode className="size-3.5" /> Handover
        </button>
        <Link
          href={`/supervisor/shift/handover?post=${post.postId}`}
          className="inline-flex min-h-8 items-center gap-1 rounded-md bg-bg-elevated px-2 text-[11px] font-semibold text-text-secondary transition hover:bg-bg-surface"
        >
          <History className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function LiveOccupancyBoard() {
  const [roleFilter, setRoleFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [search, setSearch] = useState("");
  const { data, loading, error, refresh } = useApiResource<ShiftLiveResponse>(
    "/api/supervisor/shift/live",
    { ttlMs: 15_000 }
  );
  usePolling(refresh, { intervalMs: 30_000 });

  const posts = data?.data.occupancy.posts ?? [];
  const stats = data?.data.occupancy.stats;

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (roleFilter !== "all" && p.holderRole !== roleFilter) return false;
      if (stateFilter !== "all" && p.state !== stateFilter) return false;
      if (
        search &&
        !p.name.toLowerCase().includes(search.toLowerCase()) &&
        !p.code.toLowerCase().includes(search.toLowerCase()) &&
        !(p.holderName ?? "").toLowerCase().includes(search.toLowerCase())
      )
        return false;
      return true;
    });
  }, [posts, roleFilter, stateFilter, search]);

  const scanner = useQrScanner((token) => {
    fetch("/api/supervisor/shift/handover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete",
        token,
      }),
    }).then((r) => r.json()).catch(() => null);
  });

  if (loading && posts.length === 0) return <ListSkeleton rows={4} />;
  if (error && posts.length === 0)
    return (
      <EmptyState
        title="Could not load post occupancy"
        description="The occupancy board is unavailable right now."
        action={
          <button
            type="button"
            onClick={refresh}
            className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white"
          >
            Retry
          </button>
        }
      />
    );
  if (!loading && posts.length === 0)
    return (
      <EmptyState
        title="No active posts"
        description="No institutional duty posts are configured. Create posts in the team → posts view."
        reason="clear_queue"
        action={
          <Link
            href="/supervisor/team/posts"
            className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white"
          >
            Manage posts
          </Link>
        }
      />
    );

  return (
    <div className="space-y-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {stats && (
          <>
            <KpiStat label="Posts" value={stats.totalPosts} />
            <KpiStat label="Occupied" value={stats.occupied} tone="ok" />
            <KpiStat label="Available" value={stats.available} tone="info" />
            <KpiStat
              label="Uncovered"
              value={stats.uncovered}
              tone={stats.uncovered > 0 ? "bad" : "neutral"}
            />
            <KpiStat label="Operators" value={stats.activeOperators} />
            <KpiStat
              label="Handovers"
              value={stats.pendingHandovers}
              tone={stats.pendingHandovers > 0 ? "warn" : "neutral"}
            />
            <KpiStat
              label="Overdue"
              value={stats.overdueDuties}
              tone={stats.overdueDuties > 0 ? "bad" : "neutral"}
            />
            <KpiStat
              label="Needs attention"
              value={stats.needsAttention}
              tone={stats.needsAttention > 0 ? "bad" : "neutral"}
            />
          </>
        )}
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search post, code, holder…"
            className="surface-card min-h-9 w-full bg-bg-surface px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="surface-card min-h-9 bg-bg-surface px-2 py-1.5 text-xs text-text-primary focus:outline-none"
        >
          <option value="all">All roles</option>
          {["operator", "worker", "staff", "caretaker", "deputy_warden", "hostel_manager", "supervisor"].map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="surface-card min-h-9 bg-bg-surface px-2 py-1.5 text-xs text-text-primary focus:outline-none"
        >
          <option value="all">All states</option>
          {Object.keys(POST_STATE_META).map((s) => (
            <option key={s} value={s}>
              {POST_STATE_META[s as keyof typeof POST_STATE_META].label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={scanner.start}
          disabled={scanner.status === "scanning"}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-bg-elevated px-3 text-xs font-semibold text-text-secondary disabled:opacity-40"
        >
          <Radio className="size-3.5" />
          {scanner.status === "scanning" ? "Scanning…" : "Scan handover QR"}
        </button>
      </div>

      {/* Scanner surface + manual fallback */}
      {scanner.status === "scanning" && (
        <div className="relative surface-card overflow-hidden rounded-xl bg-bg-base">
          <video ref={scanner.videoRef} className="h-48 w-full object-cover" muted playsInline />
          <button
            type="button"
            onClick={scanner.stop}
            className="absolute right-2 top-2 rounded bg-black/60 px-2 py-1 text-[10px] font-semibold text-white"
          >
            Stop
          </button>
        </div>
      )}
      {(scanner.status === "denied" || scanner.status === "unsupported") && (
        <div className="surface-card flex flex-col gap-2 rounded-xl bg-bg-surface p-3 sm:flex-row sm:items-center">
          <AlertTriangle className="size-4 shrink-0 text-action-warning" />
          <p className="flex-1 text-xs text-text-secondary">
            {scanner.status === "denied"
              ? "Camera permission denied — enter the handover token manually."
              : "Live camera scanning is unavailable in this browser — enter the handover token manually."}
          </p>
          <input
            value={scanner.manual}
            onChange={(e) => scanner.setManual(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && scanner.submitManual()}
            placeholder="Handover token"
            className="surface-card min-h-9 w-full bg-bg-base px-2 py-1.5 text-xs sm:w-56"
          />
          <button
            type="button"
            onClick={scanner.submitManual}
            className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white"
          >
            Verify
          </button>
        </div>
      )}

      {/* Occupancy grid */}
      {filtered.length === 0 ? (
        <p className="text-xs text-text-muted">No posts match the current filters.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <OccupancyCard key={p.postId} post={p} />
          ))}
        </div>
      )}
    </div>
  );
}
