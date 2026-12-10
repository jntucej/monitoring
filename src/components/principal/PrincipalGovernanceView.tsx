"use client";
import { useState } from "react";
import { ShieldCheck, Undo2, CheckCircle2, AlertTriangle } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";

interface Props {
  userId: string;
}

const DOMAINS = [
  { key: "routing_policies", label: "Routing Policies" },
  { key: "governance_matrix", label: "Governance Matrix" },
  { key: "retention_policy_rules", label: "Retention Rules" },
  { key: "lifecycle_playbooks", label: "Lifecycle Playbooks" },
];

// Role-separated PRINCIPAL (owner) governance workbench. Surfaces the
// concurrent regulations from the live catalog + a step-up / co-approver
// quorum action wired to POST /api/principal/policy/publish-or-rollback.
export default function PrincipalGovernanceView({ userId }: Props) {
  const { catalog } = useCatalog();
  const regs = catalog?.regulations ?? [];
  const [domain, setDomain] = useState(DOMAINS[0].key);
  const [policyKey, setPolicyKey] = useState("");
  const [action, setAction] = useState<"publish" | "rollback">("publish");
  const [stepUp, setStepUp] = useState("");
  const [coApprover, setCoApprover] = useState("");
  const [coRole, setCoRole] = useState("sysadmin");
  const [msg, setMsg] = useState<string | null>(null);

  async function act() {
    if (!policyKey.trim() || !stepUp.trim()) {
      setMsg("Policy key and step-up confirmation are required.");
      return;
    }
    // Meta-rule: governance_matrix requires a 2-person quorum.
    if (domain === "governance_matrix" && !coApprover.trim()) {
      setMsg("Governance-matrix action requires a co-approver (Principal + Sysadmin quorum).");
      return;
    }
    const r = await fetch("/api/principal/policy/publish-or-rollback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain,
        key: policyKey.trim(),
        action,
        step_up_token: stepUp.trim(),
        co_approver_id: coApprover.trim() || undefined,
        co_approver_role: coRole,
      }),
    });
    if (r.ok) {
      setMsg(`${action === "publish" ? "Published" : "Rolled back"} ${domain}/${policyKey}.`);
      setPolicyKey("");
      setStepUp("");
    } else {
      setMsg(`Action failed: HTTP ${r.status}`);
    }
  }

  const cls = "border border-slate-300 rounded-lg px-2 py-1.5 text-xs";

  return (
    <div className="space-y-4 p-4">
      {/* Concurrent regulations — read-only pulse from the live catalog */}
      <div className="rounded-2xl border p-4 space-y-2">
        <div className="flex items-center justify-between border-b pb-2">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Concurrent Regulations
          </h2>
          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-semibold">
            Meta-Rule: Principal + Sysadmin Quorum
          </span>
        </div>
        {regs.length === 0 && <p className="text-xs text-muted-foreground">No regulations in the live catalog yet.</p>}
        {regs.map((reg) => (
          <div key={reg.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border p-3 text-xs">
            <div>
              <div className="font-bold text-foreground">{reg.code} — {reg.name ?? reg.code}</div>
              <div className="text-muted-foreground">
                Credits {reg.minCredits}–{reg.maxCredits} · Attendance gate {regs[0] ? "75%" : "—"}
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${reg.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
              {reg.isActive ? "ACTIVE" : "PHASE_OUT"}
            </span>
          </div>
        ))}
      </div>

      {/* Publish / rollback quorum action */}
      <div className="rounded-2xl border p-4 space-y-3 text-xs">
        <h3 className="font-bold text-sm">Publish / Rollback (Step-Up + Co-Approver)</h3>
        <div className="grid grid-cols-2 gap-2">
          <select className={cls} value={domain} onChange={(e) => setDomain(e.target.value)}>
            {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
          <select className={cls} value={action} onChange={(e) => setAction(e.target.value as "publish" | "rollback")}>
            <option value="publish">Step-Up & Publish</option>
            <option value="rollback">1-Click Rollback</option>
          </select>
          <input className={cls} placeholder="Policy / action key" value={policyKey} onChange={(e) => setPolicyKey(e.target.value)} />
          <input className={cls} placeholder="Step-up confirmation (non-empty)" value={stepUp} onChange={(e) => setStepUp(e.target.value)} />
          <input className={cls} placeholder="Co-approver user id (quorum)" value={coApprover} onChange={(e) => setCoApprover(e.target.value)} />
          <select className={cls} value={coRole} onChange={(e) => setCoRole(e.target.value)}>
            <option value="sysadmin">Co-approver role: sysadmin</option>
            <option value="principal">Co-approver role: principal</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={act} className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold flex items-center gap-1.5">
            {action === "publish" ? <CheckCircle2 className="w-4 h-4" /> : <Undo2 className="w-4 h-4" />}
            {action === "publish" ? "Publish Policy" : "Roll Back"}
          </button>
          <span className="text-[11px] text-muted-foreground">Actor: {userId}</span>
        </div>
        {msg && (
          <div className={`p-2.5 rounded-xl flex items-center gap-2 ${msg.includes("failed") || msg.includes("requires") || msg.includes("required") ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
            {msg.includes("failed") || msg.includes("requires") || msg.includes("required") ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
