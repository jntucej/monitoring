"use client";

import { useCallback, useState } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import {
  OPERATOR_CARD_CLASS,
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import { CheckCircle2, Loader2, Scan, User, XCircle, ArrowRightLeft } from "lucide-react";
import { CameraCapture } from "@/components/operator/CameraCapture";

interface ValidatedPass {
  id: string;
  token: string;
  visitorName: string;
  visitorPhone: string | null;
  visitorAge: number | null;
  visitorGender: string | null;
  visitorEmail: string | null;
  visitorAddress: string | null;
  visitorPhotoUrl: string | null;
  purpose: string;
  hostName: string;
  hostDepartment: string | null;
  gateId: string;
  locationName: string | null;
  status: string;
  currentUses: number;
  maxUses: number;
  validUntil: string;
}

type ScanState = "idle" | "validated" | "confirming" | "success" | "error";

const NAV_LINKS = [
  { href: "/(operator)/operator", label: "Gate Desk", icon: <Scan size={16} /> },
  { href: "/(operator)/gate", label: "Gate Control", icon: <User size={16} /> },
];

export default function VisitorScanPage() {
  const { addToast } = useToast();
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [scanError, setScanError] = useState<string | null>(null);
  const [pass, setPass] = useState<ValidatedPass | null>(null);
  const [direction, setDirection] = useState<"IN" | "OUT">("IN");
  const [visitorNameOverride, setVisitorNameOverride] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const validateToken = useCallback(async (token: string) => {
    setScanState("idle");
    setScanError(null);
    try {
      const res = await fetch("/api/visitor-passes/validate", {
        method: "POST",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || "Invalid or expired pass");
      }

      const data = await res.json();
      setPass(data.data.pass);
      setScanState("validated");
    } catch (err) {
      setScanState("idle");
      const msg = err instanceof Error ? err.message : "Invalid pass token";
      setScanError(msg);
      addToast({ title: "Invalid Pass", message: msg, variant: "error" });
    }
  }, [addToast]);

  const handleConfirm = async () => {
    if (!pass) return;
    setConfirming(true);
    try {
      const res = await fetch(`/api/visitor-passes/${pass.id}/scan`, {
        method: "POST",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({
          passId: pass.id,
          direction,
          visitorName: visitorNameOverride.trim() || pass.visitorName,
          visitorPhotoUrl: photoDataUrl || pass.visitorPhotoUrl || null,
          gateId: pass.gateId,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || "Scan failed");
      }

      await res.json();
      setScanState("success");
      addToast({
        title: "Scanned",
        message: `Visitor ${pass.visitorName} ${direction === "IN" ? "checked in" : "checked out"}. Movement logged.`,
        variant: "success",
      });
      setTimeout(() => {
        setScanState("idle");
        setPass(null);
        setConfirming(false);
        setVisitorNameOverride("");
      }, 2000);
    } catch (err) {
      setConfirming(false);
      const msg = err instanceof Error ? err.message : "Scan failed";
      setScanError(msg);
      addToast({ title: "Scan Failed", message: msg, variant: "error" });
    }
  };

  const handleManualEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const formEl = e.currentTarget as HTMLFormElement;
    const input = formEl.elements.namedItem("token") as HTMLInputElement | null;
    if (input) validateToken(input.value);
  };

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <DrillDownNav links={NAV_LINKS} />
      <ContextSituationBar contextLabel="Gate Operations · Visitor Scan" />

      <PageHeader
        title="Gate Visitor Scan"
        subtitle="Scan a visitor's QR-coded day pass to check them in or out at the gate."
        actions={
          <button
            onClick={() => setScanState("idle")}
            className={operatorButtonClass("ghost", "md")}
          >
            <Scan size={18} /> Rescan
          </button>
        }
      />

      {scanError && (
        <OperatorAlert tone="danger">{scanError}</OperatorAlert>
      )}

      {/* Manual token entry */}
      <OperatorCard className={OPERATOR_CARD_CLASS}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Enter Pass Token</h3>
          <span className="text-xs text-text-muted">QR code or typed token</span>
        </div>

        <form onSubmit={handleManualEntry} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-text-muted mb-1">Pass Token</label>
              <input
                name="token"
                placeholder="VPASS-..."
                className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
              />
            </div>
            <div className="flex items-end">
              <button type="submit" className={operatorButtonClass("primary", "md")} disabled={scanState === "confirming"}>
                <Scan size={16} className="mr-1" /> Validate
              </button>
            </div>
          </div>
          <p className="text-xs text-text-muted">
            Hold the visitor&#39;s QR code up to a camera/scanner, or type the token shown on their pass.
          </p>
        </form>
      </OperatorCard>

      {/* Validation result + confirmation */}
      {pass && scanState === "validated" && (
        <OperatorCard className={OPERATOR_CARD_CLASS}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Confirm Visitor Pass</h3>
            <button onClick={() => setPass(null)} className="text-text-muted hover:text-text-primary">
              <XCircle size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div className="p-3 rounded-lg border bg-bg-surface flex items-center gap-4 relative">
              <div className="relative">
                {pass.visitorPhotoUrl || photoDataUrl ? (
                  <img
                    src={photoDataUrl || `/api/visitor-passes/photo/${encodeURIComponent(pass.visitorPhotoUrl!)}`}
                    alt="Visitor photo"
                    className="w-24 h-24 rounded-full object-cover border border-input"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-bg-elevated flex items-center justify-center text-[12px] text-text-muted border border-input">
                    <User size={24} className="mx-auto opacity-50" />
                  </div>
                )}
                <CameraCapture
                  onCapture={(file, dataUrl) => {
                    setPhotoDataUrl(dataUrl);
                  }}
                  label=""
                  className="absolute bottom-0 right-0 -mb-2 -mr-2"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium">{pass.visitorName}</div>
                {pass.visitorPhone && <div className="text-xs text-text-muted">{pass.visitorPhone}</div>}
                {pass.visitorAge && <div className="text-xs text-text-muted mt-1">Age: {pass.visitorAge}</div>}
                {pass.visitorGender && <div className="text-xs text-text-muted mt-1">Gender: {pass.visitorGender}</div>}
                {pass.visitorEmail && <div className="text-xs text-text-muted mt-1">Email: {pass.visitorEmail}</div>}
                {pass.visitorAddress && <div className="text-xs text-text-muted mt-1">Address: {pass.visitorAddress}</div>}
              </div>
            </div>
            <div className="p-3 rounded-lg border bg-bg-surface">
              <div className="text-xs text-text-muted">Purpose</div>
              <div className="font-medium">{pass.purpose}</div>
            </div>
            <div className="p-3 rounded-lg border bg-bg-surface">
              <div className="text-xs text-text-muted">Host</div>
              <div className="font-medium">{pass.hostName}</div>
              {pass.hostDepartment && <div className="text-xs text-text-muted">{pass.hostDepartment}</div>}
            </div>
            <div className="p-3 rounded-lg border bg-bg-surface">
              <div className="text-xs text-text-muted">Gate</div>
              <div className="font-medium">{pass.locationName || pass.gateId}</div>
            </div>
            <div className="p-3 rounded-lg border bg-bg-surface">
              <div className="text-xs text-text-muted">Uses</div>
              <div className="font-medium">{pass.currentUses}/{pass.maxUses}</div>
            </div>
            <div className="p-3 rounded-lg border bg-bg-surface">
              <div className="text-xs text-text-muted">Expires</div>
              <div className="font-medium text-xs">{new Date(pass.validUntil).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-text-muted mb-1">Direction</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as "IN" | "OUT")}
                className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
              >
                <option value="IN"><ArrowRightLeft size={16} className="mr-1" /> Check In</option>
                <option value="OUT"><ArrowRightLeft size={16} className="mr-1" /> Check Out</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Visitor Name (override)</label>
              <input
                value={visitorNameOverride}
                onChange={(e) => setVisitorNameOverride(e.target.value)}
                placeholder="Leave blank to use pass name"
                className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              onClick={() => setPass(null)}
              className={operatorButtonClass("ghost", "md")}
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={confirming}
              className={operatorButtonClass("success", "md")}
            >
              {confirming ? <Loader2 size={16} className="mr-2 animate-spin" /> : null}
              {direction === "IN" ? "Check In" : "Check Out"}
            </button>
          </div>
        </OperatorCard>
      )}

      {/* Success state */}
      {scanState === "success" && (
        <OperatorCard className={`${OPERATOR_CARD_CLASS} border-action-success`}>
          <div className="flex items-center gap-3 p-4">
            <CheckCircle2 size={24} className="text-action-success" />
            <div>
              <div className="font-medium">Visitor scanned successfully</div>
              <div className="text-xs text-text-muted">Movement logged. No visitor profile created.</div>
            </div>
          </div>
        </OperatorCard>
      )}
    </div>
  );
}
