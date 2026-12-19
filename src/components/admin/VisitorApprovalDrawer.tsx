"use client";

import { useState, useEffect, useCallback } from "react";
import { X, UserCheck, UserX, QrCode, Camera, Loader2 } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { IdQrCard } from "@/components/shared/IdQrCard";

interface ApprovalDetail {
  log: {
    id: string;
    status: string;
    purpose: string | null;
    checkInAt: string | null;
    checkOutAt: string | null;
    photoUrl: string | null;
  };
  visitor: {
    id: string | null;
    name: string | null;
    roll: string | null;
    email: string | null;
    phone: string | null;
  } | null;
  host: { name: string } | null;
}

/**
 * Visitor approval drawer — detail (visitor + host + captured photo), a
 * generated QR verification token, and approve / deny actions.
 *
 * Honest empty states: when the visitor has no identifiable roll, the QR is
 * not issued and the drawer says so rather than showing a fake code. The
 * photo slot shows a camera placeholder when nothing was captured.
 */
export function VisitorApprovalDrawer({
  logId,
  onClose,
  onChanged,
}: {
  logId: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [detail, setDetail] = useState<ApprovalDetail | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/visitors/${logId}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) {
        setDetail(json.data ?? json);
        setLoaded(true);
      } else {
        setError(typeof json?.error === "string" ? json.error : "Failed to load visitor");
      }
    } catch {
      setError("Network error loading visitor");
    } finally {
      setBusy(false);
    }
  }, [logId]);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/visitors/${logId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "approve" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) {
        setQrToken(json.data?.qrToken ?? null);
        onChanged?.();
      } else {
        setError(typeof json?.error === "string" ? json.error : "Approval failed");
      }
    } catch {
      setError("Network error approving visitor");
    } finally {
      setBusy(false);
    }
  };

  const deny = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/visitors/${logId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "deny" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) {
        onChanged?.();
        onClose();
      } else {
        setError(typeof json?.error === "string" ? json.error : "Deny failed");
      }
    } catch {
      setError("Network error denying visitor");
    } finally {
      setBusy(false);
    }
  };

  const canQr = Boolean(qrToken) || (detail?.visitor?.id && detail?.visitor?.roll);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto surface-card bg-bg-surface rounded-t-2xl sm:rounded-2xl p-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-base font-bold text-text-primary">Visitor approval</h3>
            <p className="text-xs text-text-muted">{detail?.visitor?.name ?? "Loading…"}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-bg-elevated" aria-label="Close">
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        {error && (
          <div className="text-xs text-action-danger bg-rose-500/10 rounded p-2">{error}</div>
        )}

        {/* Detail */}
        {detail ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <Field label="Purpose" value={detail.log.purpose} />
              <Field label="Host" value={detail.host?.name ?? "—"} />
              <Field label="Roll / ID" value={detail.visitor?.roll ?? detail.visitor?.id ?? "—"} />
              <Field label="Phone" value={detail.visitor?.phone ?? "—"} />
              <Field label="Checked in" value={detail.log.checkInAt ? new Date(detail.log.checkInAt).toLocaleString("en-IN") : "—"} />
              <Field label="Status" value={detail.log.status} />
            </div>

            {/* Photo capture */}
            <div>
              <p className="text-xs font-semibold text-text-muted mb-1 flex items-center gap-1">
                <Camera className="w-3.5 h-3.5" /> Captured photo
              </p>
              {detail.log.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={detail.log.photoUrl}
                  alt="Visitor"
                  className="h-32 w-32 object-cover rounded-lg border border-border"
                />
              ) : (
                <div className="h-32 w-32 rounded-lg border border-dashed border-border bg-bg-elevated flex items-center justify-center">
                  <span className="text-xs text-text-muted text-center px-2">No photo captured yet</span>
                </div>
              )}
            </div>

            {/* QR token */}
            <div>
              <p className="text-xs font-semibold text-text-muted mb-1 flex items-center gap-1">
                <QrCode className="w-3.5 h-3.5" /> Entry QR
              </p>
              {qrToken ? (
                <IdQrCard value={qrToken} label="Verification token" />
              ) : canQr ? (
                <button
                  onClick={approve}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-action-primary hover:underline disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
                  Generate QR token
                </button>
              ) : (
                <p className="text-xs text-text-muted">
                  QR cannot be issued — visitor has no identifiable roll/ID on file.
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2 border-t border-border">
              <button
                onClick={approve}
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-11 rounded-lg bg-emerald-500/15 text-action-success text-xs font-semibold hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4" /> Approve
              </button>
              <button
                onClick={deny}
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-11 rounded-lg bg-rose-500/15 text-action-danger text-xs font-semibold hover:bg-rose-500/25 disabled:opacity-50"
              >
                <UserX className="w-4 h-4" /> Deny / Check out
              </button>
            </div>
          </div>
        ) : (
          !loaded && !error && (
            <div className="h-40 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-text-muted" />
            </div>
          )
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wide text-text-muted">{label}</p>
      <p className="text-text-primary truncate">{value || "—"}</p>
    </div>
  );
}
