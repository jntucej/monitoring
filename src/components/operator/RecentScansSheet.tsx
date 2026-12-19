"use client";

// Swipe-up gesture target + bottom sheet listing the operator's recent
// scans. Tapping a row opens ScanDetailModal. Replaces the dead
// ScanDetailModal mount that used to sit on the scanning surface.

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronUp, Clock, ScanLine } from "lucide-react";
import { formatTime } from "@/lib/utils";

export type RecentScan = {
  id: string;
  direction: "IN" | "OUT";
  roll: string;
  name?: string;
  reason?: string | null;
  locationName?: string | null;
  isManual?: boolean;
  isCorrection?: boolean;
  timestamp: string;
};

export type RecentScansSheetProps = {
  scans: RecentScan[];
  /** Rendered inside the bottom sheet's header. */
  locationName?: string;
};

const SWIPE_THRESHOLD_PX = 48;

export function RecentScansSheet({ scans, locationName }: RecentScansSheetProps) {
  const [open, setOpen] = useState(false);
  const [dragPx, setDragPx] = useState(0);
  const [detailScan, setDetailScan] = useState<RecentScan | null>(null);
  const startDragY = useRef<number | null>(null);
  const swiping = useRef(false);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    // Only the up-swipe from the target matters; ignore clicks on the list.
    startDragY.current = e.clientY;
    swiping.current = true;
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!swiping.current || startDragY.current == null) return;
    const delta = Math.max(0, startDragY.current - e.clientY);
    setDragPx(Math.min(delta, 120));
  }, []);

  const onPointerUp = useCallback(() => {
    if (!swiping.current) return;
    swiping.current = false;
    startDragY.current = null;
    if (dragPx >= SWIPE_THRESHOLD_PX) setOpen(true);
    setDragPx(0);
  }, [dragPx]);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const sheetOpen = open || detailScan != null;

  return (
    <>
      {/* Up-swipe target, pinned to the bottom of the desk just above the
          IN/OUT decision bar. Hidden when the sheet is open. */}
      {!open && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Swipe up for recent scans"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") setOpen(true);
          }}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-0.5 select-none touch-none cursor-grab active:cursor-grabbing"
          style={{ transform: `translate(-50%, ${-Math.round(dragPx / 3)}px)` }}
        >
          <ChevronUp
            className="h-5 w-5 text-text-muted"
            style={{ opacity: 0.4 + dragPx / 160 }}
            aria-hidden
          />
          <span className="text-xs font-medium text-text-muted">
            {scans.length} recent
          </span>
        </div>
      )}

      {/* Bottom sheet */}
      {sheetOpen && (
        <div className="fixed inset-0 z-70" role="dialog" aria-modal="true" aria-label="Recent scans">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => {
              if (!detailScan) setOpen(false);
              setDetailScan(null);
            }}
            aria-hidden
          />
          <div
            className="absolute inset-x-0 bottom-0 max-h-[70dvh] rounded-t-2xl bg-bg-surface border-t border-border shadow-2xl flex flex-col"
            style={{ maxHeight: "70dvh" }}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-1">
              <div className="flex items-center gap-2">
                <ScanLine className="h-4 w-4 text-text-muted" aria-hidden />
                <h2 className="text-sm font-bold text-text-primary">
                  Recent scans{locationName ? ` · ${locationName}` : ""}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setDetailScan(null);
                }}
                className="min-h-11 rounded-lg px-3 text-xs font-semibold text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {scans.length === 0 ? (
                <p className="text-sm text-text-muted py-6 text-center">
                  No recent scans yet.
                </p>
              ) : (
                scans.map((scan) => (
                  <button
                    key={scan.id}
                    type="button"
                    onClick={() => setDetailScan(scan)}
                    className="surface-card flex min-h-14 w-full items-center gap-3 bg-bg-base p-3 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <div
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        scan.direction === "IN"
                          ? "bg-action-success/15 text-action-success"
                          : "bg-action-warning/15 text-action-warning"
                      }`}
                    >
                      {scan.direction === "IN" ? "IN" : "OUT"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-text-primary truncate">
                        {scan.name || scan.roll || "Unknown"}
                      </p>
                      <p className="text-xs text-text-muted">
                        {scan.roll}
                        {scan.reason ? ` · ${scan.reason}` : ""}
                        {scan.isCorrection ? " · correction" : ""}
                      </p>
                    </div>
                    <Clock className="h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden />
                    <span className="text-xs text-text-muted shrink-0">
                      {formatTime(scan.timestamp)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Detail view for the tapped scan (ScanDetailModal's payload shape
          is the full Scan record; the recent-scans rows are lightweight
          summaries, so the detail panel fetches by roll). */}
      {detailScan && (
        <ScanDetailPanel scan={detailScan} onClose={() => setDetailScan(null)} />
      )}
    </>
  );
}


function ScanDetailPanel({ scan, onClose }: { scan: RecentScan; onClose: () => void }) {
  return (
    <div className="fixed inset-x-0 top-0 z-90 mx-auto w-full max-w-md p-4" role="dialog" aria-modal="true" aria-label="Scan detail">
      <div className="surface-card bg-bg-surface p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-text-primary">
            {scan.name || scan.roll} · {scan.direction}
          </h3>
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg px-3 text-xs font-semibold text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">Close</button>
        </div>
        <p className="text-xs text-text-secondary">
          {scan.roll}{scan.locationName ? ` · ${scan.locationName}` : ""}
          {scan.reason ? ` · ${scan.reason}` : ""}
          {scan.isManual ? " · manual" : ""}
          {scan.isCorrection ? " · correction" : ""}
        </p>
        <p className="text-xs text-text-muted">{formatTime(scan.timestamp)}</p>
      </div>
    </div>
  );
}
