"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function TpoEligibleStudentDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [evaluation, setEvaluation] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { load(); }, [id]);
  async function load() {
    if (!id) return;
    const r = await fetch(`/api/tpo/eligibility/student/${id}`);
    const j = await r.json();
    setEvaluation(j?.data?.evaluation ?? null);
  }

  async function override(newStatus: string) {
    const reason = window.prompt("Mandatory reason for manual override (audit-recorded):");
    if (!reason) return;
    const r = await fetch("/api/tpo/eligibility/overrides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evaluation_id: id, new_status: newStatus, reason }),
    });
    const j = await r.json();
    setMsg(r.ok ? "Override applied" : j?.message ?? "Override failed");
    if (r.ok) load();
  }

  if (!evaluation) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div style={{ padding: 24 }}>
      <h1>Eligibility Detail</h1>
      {msg && <p>{msg}</p>}
      <h2>Student</h2>
      <p><strong>{evaluation.name}</strong> — {evaluation.roll}</p>
      <p>Branch: {evaluation.branch ?? "n/a"} · Department: {evaluation.department ?? "n/a"} · Batch: {evaluation.graduation_year ?? "n/a"} · CGPA: {evaluation.cgpa ?? "n/a"}</p>
      <p>Active backlogs: {evaluation.active_backlogs ?? 0} · Cleared: {evaluation.cleared_backlogs ?? 0} · Lifecycle: {evaluation.lifecycle_status ?? "n/a"} · Academic: {evaluation.academic_status ?? "n/a"}</p>

      <h2>Result</h2>
      <p><strong>{evaluation.status}</strong> — Rule-set version {evaluation.rule_version}</p>
      <p>Evaluated at: {evaluation.evaluated_at}</p>

      <h3>Rule results</h3>
      <pre style={{ background: "#f5f5f5", padding: 12, borderRadius: 6, overflow: "auto" }}>
        {JSON.stringify(evaluation.rule_results, null, 2)}
      </pre>

      <h3>Failure reasons</h3>
      <ul>{(evaluation.failure_reasons ?? []).map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>

      <h3>Manual override (requires reason + audit)</h3>
      <div style={{ display: "flex", gap: 8 }}>
        {["ELIGIBLE", "NOT_ELIGIBLE", "REVIEW_REQUIRED", "DATA_UNAVAILABLE"].map((s) => (
          <button key={s} onClick={() => override(s)}>{s}</button>
        ))}
      </div>
    </div>
  );
}
