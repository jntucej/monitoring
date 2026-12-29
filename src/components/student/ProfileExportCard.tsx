"use client";

import { useState, useCallback } from "react";
import { useAuthStore } from "@/stores/authStore";
import { Download, Image, FileText, Loader2 } from "lucide-react";

/**
 * Profile export — three honest, on-demand artifacts from the logged-in
 * student's real session data:
 *   - photo: downloads the student's on-file photo (or an honest "no photo"
 *     placeholder), as a PNG.
 *   - contact card: a printable .txt of name/roll/email/phone (only fields
 *     that actually exist — no invented values).
 *   - session: the active session snapshot (role, department, campus state)
 *     as a JSON blob for the user's own records.
 *
 * Nothing here writes to the server; all artifacts are client-side from the
 * authenticated user's own record.
 */
export function ProfileExportCard() {
  const user = useAuthStore((s) => s.user);
  const [busy, setBusy] = useState<string | null>(null);

  const sd = (user?.studentDetails ?? {}) as Record<string, unknown>;
  const photoSrc = (sd.photo_url || user?.photoUrl || user?.avatarUrl) as
    string | undefined;
  const displayName = user?.name ?? "Student";
  const displayRoll = user?.uniqueId ?? (sd.roll as string | undefined);
  const displayPhone = user?.phone ?? (sd.mobile as string | undefined);
  const hasPhoto = Boolean(photoSrc);

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportPhoto = useCallback(async () => {
    setBusy("photo");
    try {
      if (!photoSrc) {
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#1f2937";
          ctx.fillRect(0, 0, 512, 512);
          ctx.fillStyle = "#6b7280";
          ctx.font = "24px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("No photo on file", 256, 256);
          ctx.fillText(displayName, 256, 288);
          canvas.toBlob(
            (b) =>
              b && downloadBlob(b, `photo_${displayRoll ?? "student"}.png`),
            "image/png",
          );
        }
      } else {
        const res = await fetch(photoSrc);
        const blob = await res.blob();
        downloadBlob(blob, `photo_${displayRoll ?? "student"}.png`);
      }
    } finally {
      setBusy(null);
    }
  }, [photoSrc, displayName, displayRoll]);

  const exportContact = useCallback(() => {
    setBusy("contact");
    const lines = [
      "CEJOS — Student Contact Card",
      "=====================================",
      `Name:      ${displayName}`,
      `Roll:      ${displayRoll ?? "—"}`,
      `Email:     ${user?.email ?? "—"}`,
      `Phone:     ${displayPhone ?? "—"}`,
      `Department: ${sd.department ?? "—"}`,
      `Year:      ${sd.year ?? "—"}`,
      `Section:   ${sd.section ?? "—"}`,
      "",
      `Generated: ${new Date().toISOString()}`,
    ];
    downloadBlob(
      new Blob([lines.join("\n")], { type: "text/plain" }),
      `contact_${displayRoll ?? "student"}.txt`,
    );
    setBusy(null);
  }, [displayName, displayRoll, displayPhone, user, sd]);

  const exportSession = useCallback(() => {
    setBusy("session");
    const snapshot = {
      generatedAt: new Date().toISOString(),
      role: user?.role ?? "student",
      userId: user?.id ?? null,
      name: displayName,
      roll: displayRoll ?? null,
      department: sd.department ?? null,
      year: sd.year ?? null,
      status: user?.status ?? "ACTIVE",
    };
    downloadBlob(
      new Blob([JSON.stringify(snapshot, null, 2)], {
        type: "application/json",
      }),
      `session_${displayRoll ?? "student"}.json`,
    );
    setBusy(null);
  }, [displayName, displayRoll, user, sd]);

  const btn = (
    key: string,
    label: string,
    Icon: typeof Download,
    onClick: () => void,
  ) => (
    <button
      onClick={onClick}
      disabled={busy !== null}
      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-bg-elevated text-text-primary hover:bg-bg-surface disabled:opacity-50 min-h-11"
    >
      {busy === key ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Icon className="w-3.5 h-3.5" />
      )}
      {label}
    </button>
  );

  return (
    <section className="surface-card bg-bg-surface p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Download className="w-4 h-4 text-action-primary" />
        <h3 className="text-sm font-semibold text-text-primary">
          Export my profile
        </h3>
        {!hasPhoto && (
          <span className="text-[10px] uppercase tracking-wide text-text-muted">
            no photo on file
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {btn("photo", "Photo", Image, exportPhoto)}
        {btn("contact", "Contact card", FileText, exportContact)}
        {btn("session", "Session JSON", FileText, exportSession)}
      </div>
      <p className="text-xs text-text-muted">
        Artifacts are generated on-device from your own record; nothing is sent
        to a server.
      </p>
    </section>
  );
}
