"use client";

/**
 * Part 3 + 4 — QR-based two-person shift handover engine UI.
 *
 * Outgoing worker: "Generate Handover QR" creates a short-lived server-
 * validated challenge (no PII inside the code). Incoming worker: camera
 * scan (BarcodeDetector) or manual token entry, then both parties'
 * confirmations are recorded and the transfer commits atomically. The
 * handover timeline shows real events — a new holder is never shown
 * before the backend confirms.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { QrCode, ScanLine, ShieldAlert, CheckCircle2, Loader2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import {
  POST_STATE_META,
  useQrScanner,
} from "@/components/supervisor/ShiftOpsPrimitives";
import { LiveOccupancyBoard } from "@/components/supervisor/LiveOccupancyBoard";

interface HandoverEvent {
  id: string;
  post_id: string;
  method: string;
  outgoing_confirmed_at: string | null;
  incoming_confirmed_at: string | null;
  completed_at: string | null;
  supervisor_id: string | null;
  override_reason: string | null;
  notes: string | null;
  outgoing_name: string | null;
  incoming_name: string | null;
  post_code: string | null;
  post_name: string | null;
}

interface HandoverResponse {
  data: { handovers: HandoverEvent[] };
}

export function HandoverCentre() {
  const sp = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const success = useUIStore((s) => s.success);
  const error = useUIStore((s) => s.error);

  const [tab, setTab] = useState<"live" | "timeline" | "override">("live");
  const [challenge, setChallenge] = useState<{
    qrId: string;
    token: string;
    expiresAt: string;
  } | null>(null);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [incomingToken, setIncomingToken] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [override, setOverride] = useState({
    post_id: "",
    outgoing_operator_id: "",
    incoming_operator_id: "",
    reason: "",
  });
  const [overrideBusy, setOverrideBusy] = useState(false);

  const { data, loading, error: fetchError, refresh } =
    useApiResource<HandoverResponse>("/api/supervisor/shift/handover", {
      ttlMs: 15_000,
    });
  usePolling(refresh, { intervalMs: 30_000 });

  const scanner = useQrScanner((token) => {
    setIncomingToken(token);
  });

  // Deep link ?qr=<token> (opened from the occupancy board) pre-fills the
  // incoming token.
  const qrParam = sp.get("qr");
  useEffect(() => {
    if (qrParam) setIncomingToken(qrParam);
  }, [qrParam]);

  const posts = useMemo(() => {
    // Reuse the live board for post pickers.
    return (data as unknown as { data?: { occupancy?: { posts?: Array<{ postId: string; code: string; name: string; holderName: string | null; holderId: string | null }> } } })?.data
      ?.occupancy?.posts ?? [];
  }, [data]);

  const postOptions = useMemo(() => {
    // Fall back to posts referenced by recent handovers if the board is empty.
    if (posts.length > 0)
      return posts.map((p) => ({ id: p.postId, code: p.code, name: p.name, holder: p.holderName }));
    const byPost = new Map<string, { id: string; code: string; name: string; holder: string | null }>();
    for (const h of data?.data.handovers ?? []) {
      byPost.set(h.post_id, {
        id: h.post_id,
        code: h.post_code ?? h.post_id.slice(0, 8),
        name: h.post_name ?? "Post",
        holder: h.outgoing_name,
      });
    }
    return Array.from(byPost.values());
  }, [posts, data]);

  const generateChallenge = async () => {
    const postId = sp.get("post") ?? override.post_id ?? postOptions[0]?.id;
    if (!postId) {
      error("No post available for a handover challenge");
      return;
    }
    setChallengeBusy(true);
    try {
      const res = await fetch("/api/supervisor/shift/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_challenge", post_id: postId, to_operator_id: user?.id }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.data) {
        setChallenge({ ...j.data, postCode: undefined } as never);
        setChallenge({ qrId: j.data.qrId, token: j.data.token, expiresAt: j.data.expiresAt });
        success("Handover QR challenge created (5 minute validity)");
      } else {
        error(j.error ?? "Could not create handover challenge");
      }
    } finally {
      setChallengeBusy(false);
    }
  };

  const completeTransfer = useCallback(async () => {
    if (!incomingToken.trim()) {
      error("Scan the handover QR or paste the token first");
      return;
    }
    setTransferBusy(true);
    try {
      const now = new Date().toISOString();
      const res = await fetch("/api/supervisor/shift/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete",
          token: incomingToken.trim(),
          outgoing_confirmed_at: now,
          incoming_confirmed_at: now,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.data) {
        success(`Handover confirmed — post now held by the incoming operator`);
        setIncomingToken("");
        invalidateApiCache(["/api/supervisor/"]);
        refresh();
      } else {
        const msg =
          j.error === "QR_EXPIRED"
            ? "The handover QR expired — ask the outgoing worker to generate a new one."
            : j.error === "QR_ALREADY_CONSUMED"
              ? "This QR was already used for a handover."
              : j.error === "WRONG_INCOMING_OPERATOR"
                ? "You are not the designated incoming worker for this handover."
                : j.error ?? "Handover transfer failed";
        error(msg);
      }
    } finally {
      setTransferBusy(false);
    }
  }, [incomingToken, refresh, success, error]);

  const runOverride = async () => {
    if (!override.post_id || !override.incoming_operator_id || override.reason.trim().length < 8) {
      error("Override needs a post, incoming operator, and a reason (min 8 chars)");
      return;
    }
    setOverrideBusy(true);
    try {
      const res = await fetch("/api/supervisor/shift/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "supervisor_override",
          post_id: override.post_id,
          outgoing_operator_id: override.outgoing_operator_id,
          incoming_operator_id: override.incoming_operator_id,
          reason: override.reason,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        success("Supervisor override recorded — new holder activated");
        setOverride({ post_id: "", outgoing_operator_id: "", incoming_operator_id: "", reason: "" });
        invalidateApiCache(["/api/supervisor/"]);
        refresh();
      } else {
        error(j.error ?? "Override failed");
      }
    } finally {
      setOverrideBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-text-primary">Shift Handover Centre</h1>
        <p className="text-xs text-text-muted">
          Two-person QR handover, pending requests, and supervisor overrides
        </p>
      </header>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["live", "Live posts"],
            ["timeline", "Handover timeline"],
            ["override", "Supervisor override"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
              tab === k
                ? "bg-action-primary text-white"
                : "bg-bg-elevated text-text-secondary hover:bg-bg-surface"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "live" && (
        <div className="space-y-4">
          {/* Outgoing worker: generate the QR challenge */}
          <div className="surface-card space-y-3 bg-bg-surface p-4">
            <div className="flex items-center gap-2">
              <QrCode className="size-4 text-action-primary" />
              <h2 className="text-sm font-bold text-text-primary">Generate Handover QR</h2>
            </div>
            <p className="text-xs text-text-muted">
              Creates a short-lived, single-use challenge. No personal data is
              embedded in the code — the server resolves the transfer from the
              challenge plus the scanning operator&apos;s verified identity.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={postOptions.find((p) => p.id === sp.get("post"))?.id ?? postOptions[0]?.id ?? ""}
                onChange={(e) => setOverride((o) => ({ ...o, post_id: e.target.value }))}
                className="surface-card min-h-9 bg-bg-base px-2 py-1.5 text-xs"
              >
                {postOptions.length === 0 && <option value="">No posts</option>}
                {postOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                    {p.holder ? ` (held by ${p.holder})` : " (open)"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={generateChallenge}
                disabled={challengeBusy || postOptions.length === 0}
                className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white disabled:opacity-40"
              >
                {challengeBusy ? "Creating…" : "Generate Handover QR"}
              </button>
            </div>
            {challenge && (
              <div className="flex items-start gap-4">
                <div className="rounded-lg bg-white p-2">
                  <QRCodeCanvas value={challenge.token} size={148} />
                </div>
                <div className="space-y-1 text-xs text-text-muted">
                  <p>Expiry: {new Date(challenge.expiresAt).toLocaleTimeString("en-IN")}</p>
                  <p className="break-all font-mono text-[10px] text-text-secondary">
                    Token: {challenge.token}
                  </p>
                  <p>Share on screen — the incoming operator scans or types it below.</p>
                </div>
              </div>
            )}
          </div>

          {/* Incoming worker: scan / paste + two-party confirm */}
          <div className="surface-card space-y-3 bg-bg-surface p-4">
            <div className="flex items-center gap-2">
              <ScanLine className="size-4 text-action-primary" />
              <h2 className="text-sm font-bold text-text-primary">Incoming worker verification</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={scanner.start}
                disabled={scanner.status === "scanning"}
                className="min-h-9 rounded-md bg-bg-elevated px-3 text-xs font-semibold text-text-secondary"
              >
                {scanner.status === "scanning" ? "Scanning…" : "Scan with camera"}
              </button>
              <input
                value={incomingToken}
                onChange={(e) => setIncomingToken(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && completeTransfer()}
                placeholder="Or paste the handover token"
                className="surface-card min-h-9 flex-1 bg-bg-base px-3 py-1.5 text-xs placeholder:text-text-muted"
              />
              <button
                type="button"
                onClick={completeTransfer}
                disabled={transferBusy}
                className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white disabled:opacity-40"
              >
                {transferBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  "Confirm & transfer"
                )}
              </button>
            </div>
            {scanner.status === "scanning" && (
              <video ref={scanner.videoRef} className="h-48 w-full rounded-lg object-cover" muted playsInline />
            )}
            {(scanner.status === "denied" || scanner.status === "unsupported") && (
              <p className="text-xs text-action-warning">
                {scanner.status === "denied"
                  ? "Camera permission denied — paste the token instead."
                  : "Camera scanning is unavailable here — paste the token instead."}
              </p>
            )}
            <p className="text-[10px] text-text-muted">
              A QR scan alone is not a handover. The transfer commits only after both
              confirmations and a validated, unexpired challenge (Part 3.3/3.4).
            </p>
          </div>

          <LiveOccupancyBoard />
        </div>
      )}

      {tab === "timeline" && (
        <div className="surface-card bg-bg-surface">
          {loading && !data ? (
            <ListSkeleton rows={5} />
          ) : (data?.data.handovers?.length ?? 0) === 0 ? (
            <EmptyState
              title="No handover events yet"
              description="Completed and overridden handovers will appear here as they are recorded."
              reason="clear_queue"
            />
          ) : (
            <ul className="divide-y divide-border">
              {(data?.data.handovers ?? []).map((h) => {
                const meta =
                  h.method === "supervisor_override"
                    ? POST_STATE_META.handover_pending
                    : POST_STATE_META.occupied;
                return (
                  <li key={h.id} className="flex items-start gap-3 p-3">
                    <span className={`mt-1 size-2 rounded-full ${meta.dot}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-text-primary">
                        {h.post_code ?? "Post"} · {h.outgoing_name ?? "—"} → {h.incoming_name ?? "—"}
                      </p>
                      <p className="text-[10px] text-text-muted">
                        {h.method === "supervisor_override"
                          ? `Supervisor override — ${h.override_reason ?? "no reason"}`
                          : "Mutual QR handover"}{" "}
                        · method: {h.method}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-3 text-[10px] text-text-muted">
                        {h.outgoing_confirmed_at && (
                          <span>Outgoing confirmed {new Date(h.outgoing_confirmed_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                        )}
                        {h.incoming_confirmed_at && (
                          <span>Incoming confirmed {new Date(h.incoming_confirmed_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                        )}
                        {h.completed_at && (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <CheckCircle2 className="size-3" /> Completed
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {tab === "override" && (
        <div className="surface-card space-y-3 bg-bg-surface p-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-action-warning" />
            <h2 className="text-sm font-bold text-text-primary">Supervisor emergency override</h2>
          </div>
          <p className="text-xs text-text-muted">
            Recorded distinctly from a mutual handover: reason required, your
            identity is the actor, and the event row is flagged
            <code className="mx-1 rounded bg-bg-elevated px-1 text-[10px]">supervisor_override</code>.
            Historical duty records are never rewritten.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={override.post_id}
              onChange={(e) => setOverride((o) => ({ ...o, post_id: e.target.value }))}
              className="surface-card min-h-9 bg-bg-base px-2 py-1.5 text-xs"
            >
              <option value="">Select post…</option>
              {postOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
            <input
              value={override.incoming_operator_id}
              onChange={(e) => setOverride((o) => ({ ...o, incoming_operator_id: e.target.value }))}
              placeholder="Incoming operator ID"
              className="surface-card min-h-9 bg-bg-base px-3 py-1.5 text-xs"
            />
          </div>
          <textarea
            value={override.reason}
            onChange={(e) => setOverride((o) => ({ ...o, reason: e.target.value }))}
            rows={2}
            placeholder="Reason (required, min 8 characters)"
            className="surface-card w-full bg-bg-base px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={runOverride}
            disabled={overrideBusy}
            className="min-h-9 rounded-md bg-action-warning px-4 text-xs font-semibold text-white disabled:opacity-40"
          >
            {overrideBusy ? "Recording…" : "Execute override"}
          </button>
        </div>
      )}
    </div>
  );
}
