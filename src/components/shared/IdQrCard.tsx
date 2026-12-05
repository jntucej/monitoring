"use client";

import { QRCode } from "react-qrcode-logo";

export function IdQrCard({ value, label = "ID" }: { value: string; label?: string }) {
  if (!value) return null;
  return (
    <div className="flex flex-col items-center gap-2 p-3 rounded-lg border border-border bg-bg-surface">
      <div className="p-2 bg-white rounded-md">
        <QRCode value={value} size={128} qrStyle="dots" eyeRadius={4} />
      </div>
      <span className="text-xs font-mono text-text-muted">{label}: {value}</span>
    </div>
  );
}
