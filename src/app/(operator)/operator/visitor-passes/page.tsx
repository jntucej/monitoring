"use client";

import { useCallback, useState, useEffect } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_CARD_CLASS,
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { CameraCapture } from "@/components/operator/CameraCapture";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import { CheckCircle2, Loader2, Plus, RefreshCw, Scan, ScanLine, User } from "lucide-react";
import { PassQRCode } from "@/components/operator/PassQRCode";
import { ScannerAccessGuard } from "@/components/operator/ScannerAccessGuard";
import { GateAssignmentBadge } from "@/components/operator/GateAssignmentBadge";

interface VisitorPass {
  id: string;
  token: string;
  visitorName: string;
  visitorPhone: string | null;
  visitorPhotoUrl: string | null;
  visitorAge?: number | null;
  visitorGender?: string | null;
  visitorEmail?: string | null;
  visitorAddress?: string | null;
  idProofNumber?: string | null;
  purpose: string;
  category: string | null;
  idProofSource: string | null;
  hostName: string;
  hostDepartment: string | null;
  locationName: string | null;
  validUntil: string;
  status: string;
  currentUses: number;
  maxUses: number;
  createdAt: string;
}

interface TokenPool {
  gateId: string;
  locationName: string | null;
  dailyLimit: number;
  issuedToday: number;
  availableToday: number;
}

const NAV_LINKS = [
  { href: "/operator", label: "Gate Desk", icon: <Scan size={16} /> },
  { href: "/gate", label: "Gate Control", icon: <User size={16} /> },
];

export default function VisitorPassesPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [passes, setPasses] = useState<VisitorPass[]>([]);
  const [pools, setPools] = useState<TokenPool[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    visitorName: "",
    visitorPhone: "",
    visitorAge: "",
    visitorGender: "",
    visitorEmail: "",
    visitorAddress: "",
    visitorPhotoUrl: "",
    purpose: "",
    category: "",
    idProofSource: "",
    idProofNumber: "",
    hostName: "",
    hostDepartment: "",
    gateId: "",
    validUntilHours: 12,
    maxUses: 1,
  });
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const loadPasses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/visitor-passes?limit=50", {
        headers: await getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load passes");
      const data = await res.json();
      setPasses(data.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load passes");
      addToast({
        title: "Error",
        message: err instanceof Error ? err.message : "Failed to load passes",
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  const loadPools = useCallback(async () => {
    try {
      const res = await fetch("/api/visitor-passes/tokens", {
        headers: await getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setPools(data.data || []);
      }
    } catch {
      // Pools endpoint may not be available for all roles; ignore silently.
    }
  }, []);

  useEffect(() => {
    loadPasses();
    loadPools();
  }, [loadPasses, loadPools]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.visitorName.trim()) {
      setError("Visitor Name is required");
      return;
    }
    if (!form.purpose.trim()) {
      setError("Purpose is required");
      return;
    }
    setIssuing(true);
    try {
      const res = await fetch("/api/visitor-passes", {
        method: "POST",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorName: form.visitorName.trim(),
          visitorPhone: form.visitorPhone.trim() || null,
          visitorAge: form.visitorAge ? Number(form.visitorAge) : null,
          visitorGender: form.visitorGender || null,
          visitorEmail: form.visitorEmail.trim() || null,
          visitorAddress: form.visitorAddress.trim() || null,
          visitorPhotoUrl: form.visitorPhotoUrl || null,
          purpose: form.purpose.trim(),
          category: form.category.trim() || null,
          idProofSource: form.idProofSource.trim() || null,
          idProofNumber: form.idProofNumber.trim() || null,
          hostName: form.hostName.trim(),
          hostDepartment: form.hostDepartment.trim() || null,
          gateId: form.gateId,
          validUntilHours: form.validUntilHours,
          maxUses: form.maxUses,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || "Failed to issue pass");
      }
      const data = await res.json();
      setPasses([data.data, ...passes]);
      setShowForm(false);
      setForm({
        visitorName: "",
        visitorPhone: "",
        visitorAge: "",
        visitorGender: "",
        visitorEmail: "",
        visitorAddress: "",
        visitorPhotoUrl: "",
        purpose: "",
        category: "",
        idProofSource: "",
        idProofNumber: "",
        hostName: "",
        hostDepartment: "",
        gateId: "",
        validUntilHours: 12,
        maxUses: 1,
      });
      setPhotoPreview(null);
      loadPools();
      addToast({
        title: "Pass issued",
        message: `Day pass created for ${data.data.visitorName}`,
        variant: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue pass");
      addToast({
        title: "Error",
        message: err instanceof Error ? err.message : "Failed to issue pass",
        variant: "error",
      });
    } finally {
      setIssuing(false);
    }
  };

  if (loading) return <OperatorPageLoading />;

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <DrillDownNav links={NAV_LINKS} />
      <ContextSituationBar contextLabel="Gate Operations · Visitor Passes" />

      {/* Pass scan — gated behind gate assignment */}
      <ScannerAccessGuard target="Visitor Pass">
        <OperatorCard title="Scan Visitor Pass" description="Scan an existing visitor pass QR code at the gate">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className={operatorButtonClass("primary", "md")}
            >
              <ScanLine className="size-4" aria-hidden="true" />
              Open pass scanner
            </button>
            <p className="text-xs text-text-muted">
              Scans the pass QR code (ticket number) — never the internal UUID.
            </p>
          </div>
        </OperatorCard>
      </ScannerAccessGuard>

      {/* Gate assignment status */}
      <GateAssignmentBadge />

      <PageHeader
        title="Visitor Day Passes"
        subtitle="Issue QR-coded day passes to visitors and contractors at the gate. No visitor account is created."
        actions={
          <button
            onClick={() => setShowForm(true)}
            className={operatorButtonClass("primary", "md")}
          >
            <Plus size={18} /> Issue New Pass
          </button>
        }
      />

      {error && (
        <OperatorAlert tone="danger">
          {error}
        </OperatorAlert>
      )}

      {/* Token pool summary */}
      {pools.length > 0 && (
        <OperatorCard className={OPERATOR_CARD_CLASS}>
          <h3 className="text-sm font-semibold mb-3">Gate Token Pools</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pools.map((pool) => (
              <div key={pool.gateId} className="p-3 rounded-lg border bg-bg-surface">
                <div className="flex justify-between items-start mb-1">
                  <span className="text-sm font-medium">{pool.locationName || pool.gateId}</span>
                  <span className="text-xs text-text-muted">{pool.availableToday}/{pool.dailyLimit} left today</span>
                </div>
                <div className="w-full bg-bg-elevated h-1.5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-action-primary"
                    style={{ width: `${Math.min(100, (pool.issuedToday / pool.dailyLimit) * 100)}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </OperatorCard>
      )}

      {/* Pass list */}
      <OperatorCard className={OPERATOR_CARD_CLASS}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Issued Passes</h3>
          <button onClick={loadPasses} className="text-xs text-text-muted hover:text-text-primary">
            <RefreshCw size={14} className="mr-1" /> Refresh
          </button>
        </div>

        {passes.length === 0 ? (
          <div className="p-6 text-center text-text-muted">
            <Scan size={32} className="mx-auto mb-2 opacity-50" />
            <p>No visitor passes issued yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-xs text-text-muted border-b">
                  <th className="pb-2">Visitor</th>
                  <th className="pb-2">Category / ID</th>
                  <th className="pb-2">Photo</th>
                  <th className="pb-2">Purpose / Host</th>
                  <th className="pb-2">Gate</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Uses</th>
                  <th className="pb-2">Expires</th>
                  <th className="pb-2">QR Token</th>
                </tr>
              </thead>
              <tbody>
                {passes.map((p) => (
                  <tr key={p.id} className="border-b hover:bg-bg-elevated">
                    <td className="py-2">
                      <div className="flex items-start gap-2">
                        <User size={16} className="text-text-muted mt-0.5" />
                        <div className="flex flex-col">
                          <span className="font-medium">{p.visitorName}</span>
                          <span className="text-xs text-text-muted">
                            {[p.visitorPhone, p.visitorAge ? `${p.visitorAge} yrs` : null, p.visitorGender]
                              .filter(Boolean).join(" · ")}
                          </span>
                          {p.visitorEmail && <span className="text-xs text-text-muted">{p.visitorEmail}</span>}
                          {p.visitorAddress && <span className="text-xs text-text-muted line-clamp-1">{p.visitorAddress}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="py-2">
                      <div className="flex flex-col gap-0.5">
                        {p.category && (
                          <span className="text-xs text-text-secondary">
                            {p.category === "vendor" ? "Vendor" :
                             p.category === "guest" ? "Guest" :
                             p.category === "contractor" ? "Contractor" :
                             p.category === "delivery" ? "Delivery" :
                             p.category === "other" ? "Other" : p.category}
                          </span>
                        )}
                        {p.idProofSource && (
                          <span className="text-xs text-text-muted">
                            {p.idProofSource === "aadhaar" ? "Aadhaar" :
                             p.idProofSource === "pan" ? "PAN" :
                             p.idProofSource === "voter_id" ? "Voter ID" :
                             p.idProofSource === "passport" ? "Passport" :
                             p.idProofSource === "driving_license" ? "DL" :
                             p.idProofSource === "college_id" ? "College ID" :
                             p.idProofSource === "other" ? "Other" : p.idProofSource}
                          </span>
                        )}
                        {p.idProofNumber && (
                          <span className="text-xs text-text-muted">ID: {p.idProofNumber}</span>
                        )}
                        {!p.category && !p.idProofSource && (
                          <span className="text-xs text-text-muted">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2">
                      {p.visitorPhotoUrl ? (
                        <img
                          src={`/api/visitor-passes/photo/${encodeURIComponent(p.visitorPhotoUrl)}`}
                          alt="Visitor photo"
                          className="w-10 h-10 rounded-lg object-cover border border-input"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-bg-elevated flex items-center justify-center text-[10px] text-text-muted">
                          —
                        </div>
                      )}
                    </td>
                    <td className="py-2">
                      <div className="font-medium">{p.purpose}</div>
                      <div className="text-xs text-text-muted">{p.hostName}{p.hostDepartment ? ` · ${p.hostDepartment}` : ""}</div>
                    </td>
                    <td className="py-2 text-xs text-text-muted">{p.locationName || "—"}</td>
                    <td className="py-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                          p.status === "active"
                            ? "bg-action-success/10 text-action-success"
                            : p.status === "completed"
                            ? "bg-bg-elevated text-text-secondary"
                            : p.status === "expired"
                            ? "bg-action-danger/10 text-action-danger"
                            : "bg-bg-elevated text-text-secondary"
                        }`}
                      >
                        {p.status === "active" && <CheckCircle2 size={10} />}
                        {p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-2 text-xs">
                      {p.currentUses}/{p.maxUses}
                    </td>
                    <td className="py-2 text-xs text-text-muted">
                      {new Date(p.validUntil).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <code className="text-xs text-text-muted truncate max-w-[120px]">{p.token}</code>
                        <button
                          onClick={() => navigator.clipboard.writeText(p.token)}
                          className="text-xs text-text-muted hover:text-text-primary p-1"
                          title="Copy token"
                        >
                          <User size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </OperatorCard>

      {/* Issue form */}
      {showForm && (
        <OperatorCard className={`${OPERATOR_CARD_CLASS} border-lg border-action-primary/50`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">Issue New Visitor Pass</h3>
            <button onClick={() => setShowForm(false)} className="text-text-muted hover:text-text-primary">
              <User size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Name</label>
                <input
                  value={form.visitorName}
                  onChange={(e) => setForm({ ...form, visitorName: e.target.value })}
                  placeholder="e.g. John Doe"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Phone (optional)</label>
                <input
                  value={form.visitorPhone}
                  onChange={(e) => setForm({ ...form, visitorPhone: e.target.value })}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Photo</label>
                <div className="space-y-2">
                  <CameraCapture
                    onCapture={(file, dataUrl) => {
                      setForm({ ...form, visitorPhotoUrl: dataUrl });
                      setPhotoPreview(dataUrl);
                    }}
                    label="Capture photo"
                  />
                  {photoPreview && (
                    <div className="flex items-center gap-2">
                      <img
                        src={photoPreview}
                        alt="Visitor photo"
                        className="w-20 h-20 rounded-lg object-cover border border-input"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...form, visitorPhotoUrl: "" });
                          setPhotoPreview(null);
                        }}
                        className="text-xs text-text-muted hover:text-text-danger"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Age</label>
                <input
                  type="number"
                  value={form.visitorAge}
                  onChange={(e) => setForm({ ...form, visitorAge: e.target.value })}
                  placeholder="e.g. 25"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Gender</label>
                <select
                  value={form.visitorGender}
                  onChange={(e) => setForm({ ...form, visitorGender: e.target.value })}
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                >
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Email</label>
                <input
                  type="email"
                  value={form.visitorEmail}
                  onChange={(e) => setForm({ ...form, visitorEmail: e.target.value })}
                  placeholder="e.g. john@example.com"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Address</label>
                <textarea
                  rows={4}
                  value={form.visitorAddress}
                  onChange={(e) => setForm({ ...form, visitorAddress: e.target.value })}
                  placeholder="e.g. 123 Main St"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">ID Proof Number</label>
                <input
                  type="text"
                  value={form.idProofNumber}
                  onChange={(e) => setForm({ ...form, idProofNumber: e.target.value })}
                  placeholder="e.g. AADHAAR-2026-001"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Purpose of Visit</label>
                <input
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  placeholder="e.g. Meeting with faculty, vendor delivery"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Visitor Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                >
                  <option value="">Select category</option>
                  <option value="vendor">Vendor / Supplier</option>
                  <option value="guest">Guest / Family</option>
                  <option value="contractor">Contractor</option>
                  <option value="delivery">Delivery Personnel</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">ID Proof Source</label>
                <select
                  value={form.idProofSource}
                  onChange={(e) => setForm({ ...form, idProofSource: e.target.value })}
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                >
                  <option value="">Select ID proof</option>
                  <option value="aadhaar">Aadhaar Card</option>
                  <option value="pan">PAN Card</option>
                  <option value="voter_id">Voter ID</option>
                  <option value="passport">Passport</option>
                  <option value="driving_license">Driving License</option>
                  <option value="college_id">College ID</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs text-text-muted mb-1">Host Name</label>
                <input
                  value={form.hostName}
                  onChange={(e) => setForm({ ...form, hostName: e.target.value })}
                  placeholder="e.g. Dr. Smith"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-text-muted mb-1">Host Department (optional)</label>
                <input
                  value={form.hostDepartment}
                  onChange={(e) => setForm({ ...form, hostDepartment: e.target.value })}
                  placeholder="e.g. CSE"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Valid For (hours)</label>
                <input
                  type="number"
                  value={String(form.validUntilHours)}
                  onChange={(e) => setForm({ ...form, validUntilHours: parseInt(e.target.value) || 1 })}
                  min="1" max="168"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Max Uses</label>
                <input
                  type="number"
                  value={String(form.maxUses)}
                  onChange={(e) => setForm({ ...form, maxUses: parseInt(e.target.value) || 1 })}
                  min="1" max="10"
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </div>
              <div className="flex items-end">
                <label className="block text-xs text-text-muted mb-1">Gate</label>
                <select
                  value={form.gateId}
                  onChange={(e) => setForm({ ...form, gateId: e.target.value })}
                  className="w-full h-10 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary"
                >
                  <option value="">Select gate</option>
                  {pools.map((p) => (
                    <option key={p.gateId} value={p.gateId}>
                      {p.locationName || p.gateId}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className={operatorButtonClass("ghost", "md")}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={issuing}
                className={operatorButtonClass("success", "md")}
              >
                {issuing ? <Loader2 size={16} className="mr-2 animate-spin" /> : null} Issue Pass
              </button>
            </div>
          </form>
        </OperatorCard>
      )}
    </div>
  );
}
