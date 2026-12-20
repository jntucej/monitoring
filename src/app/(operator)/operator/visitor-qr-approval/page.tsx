"use client";

import { useCallback, useState, useEffect } from "react";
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
import { ChevronLeft, Loader2, Plus, RefreshCw, Scan, User, CheckCircle2 } from "lucide-react";
import { PassQRCode } from "@/components/operator/PassQRCode";

interface VisitorPass {
  id: string;
  token: string;
  visitorName: string;
  visitorPhone: string | null;
  visitorPhotoUrl: string | null;
  purpose: string;
  category: string | null;
  idProofSource: string | null;
  hostName: string;
  hostDepartment: string | null;
  locationName: string | null;
  validUntil: string;
  maxUses: number;
  currentUses: number;
  status: string;
  createdAt: string;
}

interface GatePool {
  gateId: string;
  locationName: string | null;
  dailyLimit: number;
  issuedToday: number;
  availableToday: number;
}

const NAV_LINKS = [
  { href: "/(operator)/operator", label: "Gate Desk", icon: <Scan size={16} /> },
  { href: "/(operator)/gate", label: "Gate Control", icon: <User size={16} /> },
];

export default function VisitorQRApprovalPanel() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [validating, setValidating] = useState(false);
  const [token, setToken] = useState("");
  const [selectedGate, setSelectedGate] = useState("");
  const [passes, setPasses] = useState<VisitorPass[]>([]);
  const [gates, setGates] = useState<GatePool[]>([]);
  const [validatedPass, setValidatedPass] = useState<VisitorPass | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentlyScanned, setRecentlyScanned] = useState<VisitorPass[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/visitor-passes/tokens", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        const data = json.data || [];
        // Derive unique gates from passes for the operator's scope.
        const gateMap = new Map<string, GatePool>();
        data.forEach((p: VisitorPass) => {
          if (!p.locationName && !p.id) return;
          gateMap.set(p.id, {
            gateId: p.id,
            locationName: p.locationName,
            dailyLimit: 0,
            issuedToday: 0,
            availableToday: 0,
          });
        });
        setGates(Array.from(gateMap.values()));
        setPasses(data);
        setRecentlyScanned(data.slice(0, 5));
      }
    } catch {
      // pools may be unavailable for some roles; ignore silently
    }
  }, []);

  const validateToken = async () => {
    if (!token.trim()) {
      setError("Please enter a visitor QR token");
      return;
    }
    setValidating(true);
    setError(null);
    try {
      const res = await fetch("/api/visitor-passes/validate", {
        method: "POST",
        headers: {
          ...(await getAuthHeaders()),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ token: token.trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          err.error?.message || `Validation failed (${res.status})`
        );
      }
      const data = await res.json();
      setValidatedPass(data?.data ?? null);
      if (!data?.data) {
        throw new Error("No pass returned");
      }
      addToast({
        title: "Token valid",
        message: `${data.data.visitorName} — ${data.data.purpose}`,
        variant: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation failed");
      setValidatedPass(null);
      addToast({
        title: "Invalid token",
        message: err instanceof Error ? err.message : "Validation failed",
        variant: "error",
      });
    } finally {
      setValidating(false);
    }
  };

  const scanPass = async (direction: "IN" | "OUT") => {
    if (!validatedPass || !selectedGate) {
      setError("Please select a gate first");
      return;
    }
    setScanning(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/visitor-passes/${validatedPass.id}/scan`,
        {
          method: "POST",
          headers: {
            ...(await getAuthHeaders()),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            passId: validatedPass.id,
            direction,
            gateId: selectedGate,
            visitorName: validatedPass.visitorName,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          err.error?.message || `Scan failed (${res.status})`
        );
      }
      const data = await res.json();
      const updatedPass = data?.data?.pass ?? validatedPass;
      setValidatedPass(updatedPass);
      setRecentlyScanned([updatedPass, ...recentlyScanned].slice(0, 5));
      addToast({
        title: `Visitor ${direction}`,
        message: `${updatedPass.visitorName} scanned ${direction === "IN" ? "in" : "out"}`,
        variant: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
      addToast({
        title: "Scan failed",
        message: err instanceof Error ? err.message : "Scan failed",
        variant: "error",
      });
    } finally {
      setScanning(false);
    }
  };

  const clearValidation = () => {
    setValidatedPass(null);
    setError(null);
    setToken("");
  };

  const canScan = Boolean(
    validatedPass && selectedGate && validatedPass.status === "active"
  );
  const usesRemaining = validatedPass
    ? validatedPass.maxUses - validatedPass.currentUses
    : 0;

  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 sm:p-6 lg:p-8">
      <DrillDownNav links={[
        { href: "/(operator)/operator", label: "Gate Desk" },
        { href: "/(operator)/visitor-qr-approval", label: "QR Approval" },
      ]} />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Visitor QR approval — scan visitor passes to approve gate entry/exit"
        why="Enter or scan a visitor QR token to validate the pass, then approve entry (IN) or exit (OUT) at your assigned gate."
        contextLabel="Visitor QR Approval"
        statusSummary="Ready to scan"
        primaryAction={{ label: "Back to desk", href: "/(operator)/operator" }}
      />
      <PageHeader
        title="Visitor QR Approval"
        subtitle="Validate a visitor pass token and approve entry/exit at the gate"
        onRefresh={() => window.location.reload()}
      />

      {/* Error / status banner */}
      {error && (
        <OperatorAlert tone="danger">
          <span className="flex items-center gap-2">
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="text-xs font-semibold text-action-danger hover:underline">
              Dismiss
            </button>
          </span>
        </OperatorAlert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Left: scan / validate */}
        <section className="lg:col-span-2 space-y-5">
          <OperatorCard
            title="Scan visitor QR"
            icon={Scan}
            description="Enter the visitor pass token to validate, then approve entry/exit."
          >
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider">
                Gate (your assigned gate)
              </label>
              <select
                value={selectedGate}
                onChange={(e) => setSelectedGate(e.target.value)}
                disabled={scanning}
                className="w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm focus:border-action-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
              >
                <option value="">Select gate</option>
                {gates.map((g) => (
                  <option key={g.gateId} value={g.gateId}>
                    {g.locationName || g.gateId}
                  </option>
                ))}
              </select>

              <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mt-3">
                Visitor QR token
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste or scan QR token (e.g. VPASS-...)"
                  disabled={validating}
                  className="w-full rounded-lg border border-border bg-bg-elevated px-3 py-2.5 text-sm focus:border-action-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
                <button
                  onClick={validateToken}
                  disabled={validating || !token.trim() || scanning}
                  className="absolute inset-y-0 right-2 flex items-center gap-1.5 rounded-lg border border-transparent bg-action-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-50 hover:brightness-110"
                >
                  {validating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Scan className="h-4 w-4" />
                  )}
                  Validate
                </button>
              </div>

              {validatedPass && (
                <div className="mt-4 rounded-xl border border-action-success/30 bg-emerald-50/40 p-3 shadow-sm">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-action-success shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary">
                        {validatedPass.visitorName}
                        {validatedPass.visitorPhone ? (
                          <span className="ml-2 text-xs font-mono text-text-muted">{validatedPass.visitorPhone}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-text-muted">
                        {validatedPass.purpose} · {validatedPass.hostName}
                      </p>
                    </div>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-text-muted uppercase text-[10px]">Status</dt>
                      <dd className={`font-semibold ${validatedPass.status === "active" ? "text-action-success" : "text-text-secondary"}`}>
                        {validatedPass.status}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted uppercase text-[10px]">Valid until</dt>
                      <dd className="font-semibold text-text-primary">
                        {new Date(validatedPass.validUntil).toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted uppercase text-[10px]">Gate</dt>
                      <dd className="font-semibold text-text-primary">
                        {validatedPass.locationName || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted uppercase text-[10px]">Uses left</dt>
                      <dd className="font-mono font-semibold text-text-primary">
                        {usesRemaining}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-col sm:flex-row gap-3 pt-4 border-t border-border">
              {canScan && usesRemaining > 0 && (
                <>
                  <button
                    onClick={() => scanPass("IN")}
                    disabled={scanning}
                    className={`flex-1 ${operatorButtonClass("success", "sm")}`}
                  >
                    <Plus className="h-4 w-4" /> Approve IN
                  </button>
                  <button
                    onClick={() => scanPass("OUT")}
                    disabled={scanning}
                    className={`flex-1 ${operatorButtonClass("secondary", "sm")}`}
                  >
                    <User className="h-4 w-4" /> Approve OUT
                  </button>
                </>
              )}
              {!canScan && validatedPass && (
                <p className="text-xs text-text-muted">
                  Cannot approve — {usesRemaining <= 0 ? "no uses remaining" : "pass not active"}.
                </p>
              )}
              <button
                onClick={clearValidation}
                className="self-start text-xs font-medium text-text-muted hover:underline"
              >
                Clear
              </button>
            </div>
          </OperatorCard>

          {/* Scanning status */}
          {scanning && (
            <div className="rounded-xl border border-action-primary bg-action-primary/10 p-4 shadow-sm animate-pulse">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-action-primary" />
                <span className="text-sm font-semibold text-action-primary">Approving visitor…</span>
              </div>
            </div>
          )}
        </section>

        {/* Right: pass list */}
        <section className="lg:col-span-2 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-primary">Visitor passes</h3>
            <button
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-xs font-medium hover:bg-bg-surface transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {passes.length === 0 ? (
            <div className={OPERATOR_CARD_CLASS} style={{ minHeight: 200 }}>
              <p className="text-xs text-text-muted text-center pt-8">
                No visitor passes found.
              </p>
            </div>
          ) : (
            <div className={OPERATOR_CARD_CLASS} style={{ minHeight: 200 }}>
              <div className="space-y-2">
                {passes.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/50 p-3 hover:bg-bg-surface/50 transition-colors cursor-pointer"
                    onClick={() => {
                      setToken(p.token);
                      setSelectedGate(p.id);
                      setValidatedPass(p);
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-text-primary truncate">
                        {p.visitorName}
                      </p>
                      <p className="text-xs text-text-muted truncate">
                        {p.purpose} · {p.hostName}
                      </p>
                      <div className="flex items-center gap-1 text-[10px] mt-1">
                        <span className={`text-[10px] font-bold uppercase rounded px-1.5 py-0.5 ${
                          p.status === "active" ? "bg-emerald-50 text-action-success" : "bg-slate-100 text-slate-600"
                        }`}>
                          {p.status}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-400">{p.locationName || "—"}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PassQRCode ticketNumber={p.token} size={44} className="shrink-0" />
                      <span className={`text-xs font-mono font-bold ${usesRemainingText(p)}`}>
                        {Math.max(0, p.maxUses - p.currentUses)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recently scanned */}
          {recentlyScanned.length > 0 && (
            <div className={OPERATOR_CARD_CLASS}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">
                Recently scanned
              </h3>
              <div className="space-y-2">
                {recentlyScanned.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-elevated p-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary truncate">{p.visitorName}</p>
                      <p className="text-[10px] text-text-muted">{p.purpose}</p>
                    </div>
                    <span className="text-[10px] font-mono text-action-success">
                      {p.status === "active" ? "ACTIVE" : p.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function usesRemainingText(p: VisitorPass): string {
  const left = Math.max(0, p.maxUses - p.currentUses);
  return left <= 0 ? "text-action-danger" : "text-text-secondary";
}
