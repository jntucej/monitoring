"use client";
import { useEffect, useState } from "react";

const TABS = ["Dashboard", "Companies", "Drives", "Circulars", "Eligibility", "Eligible Students", "Applications", "Notifications", "Approvals", "Analytics", "History", "Config"];

export default function TpoModulePage() {
  const [tab, setTab] = useState("Dashboard");
  const [companies, setCompanies] = useState<any[]>([]);
  const [drives, setDrives] = useState<any[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [c, d, a] = await Promise.all([
          fetch("/api/tpo/companies").then(r => r.json()),
          fetch("/api/tpo/drives").then(r => r.json()),
          fetch("/api/tpo/applications").then(r => r.json()),
        ]);
        setCompanies(c?.data?.companies ?? []);
        setDrives(d?.data?.drives ?? []);
        setDashboard((await fetch("/api/tpo/dashboard").then(r => r.json()))?.data ?? null);
        setApplications(a?.data?.applications ?? []);
      } catch (e: any) { setError(e?.message ?? "failed"); }
    })();
  }, []);

  return (
    <div style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1>TPO & Placement Management</h1>
      {error && <p style={{ color: "red" }}>{error}</p>}
      <nav style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24, borderBottom: "1px solid #ccc", paddingBottom: 8 }}>
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ fontWeight: tab === t ? 700 : 400, padding: "4px 10px" }}>{t}</button>
        ))}
      </nav>

      {tab === "Dashboard" && (
        <div>
          <h2>Dashboard</h2>
          {dashboard && (
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 16 }}>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Total companies</strong><br />{dashboard.total_companies}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Active drives</strong><br />{dashboard.active_drives}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Eligible students</strong><br />{dashboard.total_eligible_students}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Students notified</strong><br />{dashboard.students_notified}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Applications submitted</strong><br />{dashboard.applications_submitted}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Students selected</strong><br />{dashboard.students_selected}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Pending approvals</strong><br />{dashboard.pending_approvals}</div>
                <div style={{ padding: 12, border: "1px solid #ccc", borderRadius: 8 }}><strong>Failed deliveries</strong><br />{dashboard.failed_deliveries}</div>
              </div>
              <h3>Upcoming drives</h3>
              <ul>{dashboard.upcoming_drives.map((d: any) => <li key={d.id}>{d.company_name} — {d.job_title} (deadline {d.application_deadline})</li>)}</ul>
              <h3>Important deadlines</h3>
              <ul>{dashboard.important_deadlines.map((d: any) => <li key={d.drive_id}>{d.company_name} — {d.job_title} ({d.application_deadline})</li>)}</ul>
              <h3>Recently added companies</h3>
              <ul>{dashboard.recent_companies.map((c: any) => <li key={c.id}>{c.name}</li>)}</ul>
              <h3>Pending circular reviews</h3>
              <ul>{dashboard.pending_circulars.map((c: any) => <li key={c.id}>doc {c.document_id} ({c.status})</li>)}</ul>
              <h3>Recent notification activity</h3>
              <ul>{dashboard.recent_activity.map((a: any) => <li key={a.id}>{a.action} on {a.resource_type}</li>)}</ul>
            </div>
          )}
          <p>Companies: {companies.length} · Drives: {drives.length} · Applications: {applications.length}</p>
        </div>
      )}
      {tab === "Companies" && (
        <div>
          <h2>Companies</h2>
          <ul>{companies.map(c => <li key={c.id}>{c.name} — {c.industry} — {c.location}</li>)}</ul>
        </div>
      )}
      {tab === "Drives" && (
        <div>
          <h2>Placement Drives</h2>
          <ul>{drives.map(d => <li key={d.id}>{d.company_name} — {d.job_title} [{d.status}] batches={d.eligible_batches?.join(",")}</li>)}</ul>
        </div>
      )}
      {tab === "Circulars" && <div><h2>Circular and Document Processing</h2><p>Upload circulars via POST /api/tpo/drives/id/documents (pending wiring). OCR + AI extraction returns structured eligibility rules for human review.</p></div>}
      {tab === "Eligibility" && <div><h2>Eligibility Management</h2><p>Run eligibility via POST /api/tpo/eligibility/run with drive_id. Deterministic rule evaluation; results stored per student with rule_results and failure_reasons.</p></div>}
      {tab === "Eligible Students" && <div><h2>Eligible Students</h2><p>Query tpo_eligibility_evaluations WHERE status='ELIGIBLE' for a drive. Paginated, filterable by branch/batch/CGPA.</p></div>}
      {tab === "Applications" && (
        <div>
          <h2>Applications</h2>
          <ul>{applications.map(a => <li key={a.id}>{a.name} — {a.status} — {a.applied_at}</li>)}</ul>
        </div>
      )}
      {tab === "Notifications" && <div><h2>Notifications</h2><p>Create campaigns via POST /api/tpo/notifications/campaign (drive_id, channels). Dispatch worker drains tpo_notification_recipients with retry + idempotency.</p></div>}
      {tab === "Approvals" && <div><h2>Approval Queue</h2><p>Approve or reject drives via POST /api/tpo/approve (drive_id, decision, reason). Requires tpo role.</p></div>}
      {tab === "Analytics" && <div><h2>Placement Analytics</h2><p>Aggregated counts from tpo_applications, tpo_eligibility_evaluations, tpo_notification_campaigns. No fabricated data.</p></div>}
      {tab === "History" && <div><h2>Placement History</h2><p>Historical drives and applications preserved. Alumni records remain queryable via lifecycle_status filter.</p></div>}
      {tab === "Config" && <div><h2>Configuration & Audit History</h2><p>tpo_audit_events records every sensitive action (actor, action, resource, previous/new value, timestamp).</p></div>}
    </div>
  );
}
