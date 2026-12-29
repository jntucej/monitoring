"use client";

import { useCallback, useState } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import {
  ScanLine,
  CheckCircle2,
  XCircle,
  Loader2,
  QrCode,
  LogIn,
  LogOut,
} from "lucide-react";
import { PassQRCode } from "@/components/operator/PassQRCode";

const NAV_LINKS = [
  { href: "/operator", label: "Gate Desk" },
  { href: "/operator/pass-verification", label: "Pass Verification" },
  { href: "/operator/visitor-qr-approval", label: "Visitor QR" },
];

interface ScannedPass {
  ticketNumber: string;
  studentName: string;
  studentId: string;
  rollNumber: string;
  hostelBlock: string;
  reason: string;
  fromDate: string;
  toDate: string;
  status: string;
  qrToken: string | null;
  expiresIn: number | null;
}

export default function HostelPassScannerPage() {
  const { addToast } = useToast();
  const [ticketInput, setTicketInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scannedPass, setScannedPass] = useState<ScannedPass | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const lookupPass = useCallback(async (ticket: string) => {
    if (!ticket.trim()) return;
    setLoading(true);
    setError(null);
    setScannedPass(null);
    try {
      const res = await fetch(
        `/api/permissions/${encodeURIComponent(ticket.trim())}`,
        {
          credentials: "include",
          headers: getAuthHeaders(),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          json?.message ?? json?.error?.message ?? `HTTP ${res.status}`,
        );
      }
      const p = json.data ?? json;
      const pass: ScannedPass = {
        ticketNumber: p.ticket_number ?? p.ticketNumber ?? ticket.trim(),
        studentName: p.student?.name ?? p.student_name ?? "Unknown",
        studentId: p.student?.id ?? p.student_user_id ?? "",
        rollNumber: p.student?.student_details?.roll ?? p.roll_number ?? "—",
        hostelBlock:
          p.student?.student_details?.hostel_block ?? p.hostel_block ?? "—",
        reason: p.reason ?? p.exit_reason ?? "—",
        fromDate: p.from_date ?? p.fromDate ?? "—",
        toDate: p.to_date ?? p.toDate ?? "—",
        status: p.status ?? "—",
        qrToken: null,
        expiresIn: null,
      };

      // Fetch QR token for this pass (only if APPROVED + unused + in-window)
      try {
        const qrRes = await fetch(
          `/api/permissions/${encodeURIComponent(pass.ticketNumber)}/qr`,
          {
            credentials: "include",
            headers: getAuthHeaders(),
          },
        );
        const qrJson = await qrRes.json().catch(() => null);
        if (qrRes.ok && qrJson?.success) {
          pass.qrToken = qrJson.data?.token ?? null;
          pass.expiresIn = qrJson.data?.expiresIn ?? null;
        }
      } catch {
        // QR not available (not approved / already used / out of window) — fine
      }

      setScannedPass(pass);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lookup failed");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleScan = useCallback(async () => {
    if (!ticketInput.trim()) return;
    await lookupPass(ticketInput);
  }, [ticketInput, lookupPass]);

  const handleGateAction = useCallback(
    async (action: "GATE_OUT" | "GATE_IN") => {
      if (!scannedPass) return;
      setActionLoading(true);
      try {
        const res = await fetch("/api/hostel/passes/action", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          body: JSON.stringify({
            ticketNumber: scannedPass.ticketNumber,
            action,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(
            json?.message ?? json?.error?.message ?? `HTTP ${res.status}`,
          );
        }
        addToast({
          title: `${action === "GATE_OUT" ? "Gate exit" : "Gate entry"} recorded`,
          message: `${scannedPass.studentName} — ${scannedPass.ticketNumber}`,
          variant: "success",
        });
        // Refresh
        await lookupPass(scannedPass.ticketNumber);
      } catch (e) {
        addToast({
          title: "Action failed",
          message: e instanceof Error ? e.message : "Unknown error",
          variant: "error",
        });
      } finally {
        setActionLoading(false);
      }
    },
    [scannedPass, lookupPass, addToast],
  );

  const handleClear = useCallback(() => {
    setTicketInput("");
    setScannedPass(null);
    setError(null);
  }, []);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Hostel Pass Scanner"
        subtitle="Scan and verify hostel passes"
      />

      <ContextSituationBar
        roleLabel="Operator"
        purpose="Scan hostel passes, verify QR codes, and record gate in/out"
        why="A dedicated hostel pass scanner validates QR codes and records gate actions separately from visitor passes."
        contextLabel="Hostel Pass Scan"
        statusSummary="Lookup by ticket number, verify QR, record GATE_OUT / GATE_IN."
      />

      <DrillDownNav links={NAV_LINKS} />

      <OperatorCard title="Scan / Lookup hostel pass">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={ticketInput}
            onChange={(e) => setTicketInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleScan();
            }}
            placeholder="Enter ticket number or scan QR"
            aria-label="Ticket number"
            className="flex-1 rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleScan}
            disabled={loading || !ticketInput.trim()}
            className={operatorButtonClass("primary", "md")}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ScanLine className="size-4" />
            )}
            Lookup
          </button>
          {scannedPass && (
            <button
              type="button"
              onClick={handleClear}
              className={operatorButtonClass("ghost", "md")}
            >
              Clear
            </button>
          )}
        </div>
      </OperatorCard>

      {error && (
        <OperatorAlert tone="danger">Lookup failed: {error}</OperatorAlert>
      )}

      {scannedPass && (
        <OperatorCard title={`Pass: ${scannedPass.ticketNumber}`}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Details */}
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-text-muted">Student</span>
                <span className="font-medium text-text-primary">
                  {scannedPass.studentName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Roll</span>
                <span className="font-mono text-text-primary">
                  {scannedPass.rollNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Hostel block</span>
                <span className="text-text-primary">
                  {scannedPass.hostelBlock}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Reason</span>
                <span className="text-text-primary">{scannedPass.reason}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">From</span>
                <span className="text-text-primary">
                  {scannedPass.fromDate}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">To</span>
                <span className="text-text-primary">{scannedPass.toDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Status</span>
                <span
                  className={`font-medium ${
                    scannedPass.status === "APPROVED"
                      ? "text-emerald-600"
                      : scannedPass.status === "USED"
                        ? "text-neutral-600"
                        : "text-amber-600"
                  }`}
                >
                  {scannedPass.status}
                </span>
              </div>
            </div>

            {/* QR code */}
            <div className="flex flex-col items-center justify-center gap-2">
              {scannedPass.qrToken ? (
                <>
                  <PassQRCode
                    ticketNumber={scannedPass.ticketNumber}
                    size={180}
                  />
                  <span className="text-[11px] text-text-muted">
                    Valid for {Math.floor((scannedPass.expiresIn ?? 0) / 60)}{" "}
                    min
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 text-text-muted">
                  <QrCode className="size-12 opacity-40" />
                  <span className="text-xs">
                    QR not available (not approved / used / out of window)
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Gate actions */}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleGateAction("GATE_OUT")}
              disabled={actionLoading || scannedPass.status !== "APPROVED"}
              className={operatorButtonClass("primary", "md")}
            >
              {actionLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              Gate Out (Exit)
            </button>
            <button
              type="button"
              onClick={() => handleGateAction("GATE_IN")}
              disabled={actionLoading}
              className={operatorButtonClass("secondary", "md")}
            >
              {actionLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogIn className="size-4" />
              )}
              Gate In (Return)
            </button>
          </div>
        </OperatorCard>
      )}
    </div>
  );
}
