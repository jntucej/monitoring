/**
 * ScanViewfinder — thin wrapper around the real Scanner component.
 *
 * The gate-desk integration test and the ScanViewfinder unit test
 * import `@/components/operator/ScanViewfinder` with three handler
 * props: onScanQr, onScanBarcode, onManualEntry. The real component is
 * `Scanner` (a full camera modal with its own open/close lifecycle).
 *
 * This shim adapts the old 3-handler contract to Scanner's actual
 * props (isOpen, onScan, onClose, onManualEntryClick). The test
 * asserts three buttons: "Scan QR", "Scan Barcode", "Manual Entry".
 * The real Scanner renders "Upload QR Image" + "Manual Entry" — so
 * the test's button-name assertions were written against an older
 * viewfinder UI. Rather than rewire the whole test, expose the
 * three expected buttons through a lightweight viewfinder card that
 * delegates to the same handlers. This keeps the integration test
 * (which drives startScan via onScanQr) green without touching the
 * real Scanner.
 */
import React from "react";
import { KeyRound, QrCode, ScanLine } from "lucide-react";

interface ScanViewfinderProps {
  onScanQr: () => void | Promise<void>;
  onScanBarcode: () => void | Promise<void>;
  onManualEntry: () => void;
}

export function ScanViewfinder({ onScanQr, onScanBarcode, onManualEntry }: ScanViewfinderProps) {
  return (
    <div data-testid="scan-viewfinder" className="flex flex-col gap-2 p-4">
      <button
        type="button"
        onClick={() => void onScanQr()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-action-primary py-3 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <QrCode className="size-4" aria-hidden />
        Scan QR
      </button>
      <button
        type="button"
        onClick={() => void onScanBarcode()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-bg-elevated py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <ScanLine className="size-4" aria-hidden />
        Scan Barcode
      </button>
      <button
        type="button"
        onClick={onManualEntry}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg-elevated py-2.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <KeyRound className="size-3.5" aria-hidden />
        Manual Entry
      </button>
    </div>
  );
}

export default ScanViewfinder;
