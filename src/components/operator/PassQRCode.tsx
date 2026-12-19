"use client";

import { QRCodeSVG } from "qrcode.react";

/**
 * PassQRCode — renders a QR code for a pass ticket number.
 *
 * The ticket number (not the internal UUID) is encoded in the QR so it can be
 * scanned by the gate scanner without exposing internal identifiers to the
 * operator or visitor.
 *
 * @param ticketNumber - The unique pass ticket number to encode
 * @param size - QR code size in pixels (default 120)
 */
interface PassQRCodeProps {
  ticketNumber: string;
  size?: number;
  className?: string;
}

export function PassQRCode({ ticketNumber, size = 120, className }: PassQRCodeProps) {
  return (
    <div className={className}>
      <QRCodeSVG value={ticketNumber} size={size} level="M" />
    </div>
  );
}
