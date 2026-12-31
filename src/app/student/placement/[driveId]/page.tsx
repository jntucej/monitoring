"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";

interface Drive {
  id: string; status: string; company_name: string; company_description?: string;
  industry?: string; website?: string; job_title: string; job_description?: string;
  employment_type: string; job_location?: string; package_min?: number;
  package_max?: number; currency?: string; internship_stipend?: number;
  full_time_conversion?: string; eligible_batches?: number[];
  eligible_branches?: string[]; min_cgpa?: number; active_backlogs_allowed?: boolean;
  historical_backlogs_allowed?: boolean; required_documents?: string[];
  application_form_fields?: any; application_opens_at?: string;
  application_deadline?: string; application_url?: string;
}

interface Application { id: string; status: string; applied_at?: string; external_link_opened_at?: string; form_data?: any; }

interface Eligibility { status: string; failure_reasons?: string[]; rule_results?: any; }

export default function StudentPlacementDetailPage() {
  const params = useParams();
  const driveId = params?.driveId as string;
  const [drive, setDrive] = useState<Drive | null>(null);
  const [app, setApp] = useState<Application | null>(null);
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [externalOpened, setExternalOpened] = useState(false);

  useEffect(() => { load(); }, [driveId]);

  async function load() {
    if (!driveId) return;
    setLoading(true);
    setError(null);
    try {
      const [d, a, e] = await Promise.all([
        fetch(`/api/tpo/drives/${driveId}`).then(r => r.json()),
        fetch(`/api/tpo/applications?drive_id=${driveId}`).then(r => r.json()),
        fetch(`/api/tpo/eligibility/me?drive_id=${encodeURIComponent(driveId)}`).then(r => r.json()),
      ]);
      if (!d?.data?.drive) throw new Error(d?.message ?? "Drive not found");
      setDrive(d.data.drive);
      setApp((a?.data?.applications ?? [])[0] ?? null);
      // Find this student's own eligibility
      const ev = e?.data?.evaluation;
      if (ev) setElig({ status: ev.status, failure_reasons: ev.failure_reasons, rule_results: ev.rule_results });
      // Pre-populate form defaults
      const cfg = d.data.drive.application_form_fields;
      const defaults: Record<string, any> = {};
      if (cfg?.fields) for (const f of cfg.fields) if (f.default !== undefined) defaults[f.name] = f.default;
      setFormData(defaults);
    } catch (err: any) { setError(err?.message ?? "Failed to load"); }
    finally { setLoading(false); }
  }

  function validateForm(config: any): boolean {
    const errs: Record<string, string> = {};
    const fields = config?.fields ?? [];
    for (const f of fields) {
      const v = formData[f.name];
      const has = v !== undefined && v !== null && v !== "";
      if (f.required && !has) { errs[f.name] = "Required"; continue; }
      if (!has) continue;
      switch (f.type) {
        case "email": if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errs[f.name] = "Invalid email"; break;
        case "url": try { new URL(v); } catch { errs[f.name] = "Invalid URL"; } break;
        case "number": {
          const n = Number(v); if (isNaN(n)) errs[f.name] = "Must be a number";
          else { if (f.min != null && n < f.min) errs[f.name] = `Min ${f.min}`; if (f.max != null && n > f.max) errs[f.name] = `Max ${f.max}`; } break;
        }
        case "select": case "radio": if (!f.options?.includes(v)) errs[f.name] = "Invalid option"; break;
        case "checkbox": if (v !== true) errs[f.name] = "Must be checked"; break;
        case "date": if (isNaN(new Date(v).getTime())) errs[f.name] = "Invalid date"; break;
        default: if (f.maxLength && v.length > f.maxLength) errs[f.name] = `Max ${f.maxLength} chars`; break;
      }
    }
    // Reject unknown keys
    const allowed = new Set((fields as any[]).map((f: any) => f.name));
    for (const k of Object.keys(formData)) if (!allowed.has(k)) errs[k] = "Unknown field";
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function applyInternal() {
    if (!drive) return;
    const cfg = drive.application_form_fields;
    if (!validateForm(cfg)) return;
    setSubmitting(true);
    try {
      const r = await fetch("/api/tpo/applications", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drive_id: drive.id, form_data: formData }),
      });
      const j = await r.json();
      if (!r.ok) { alert(j?.message ?? "Apply failed"); return; }
      setApp(j.data.application);
      setSuccess(true);
    } finally { setSubmitting(false); }
  }

  async function openExternal() {
    if (!drive?.application_url) return;
    await fetch("/api/tpo/applications/external-open", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drive_id: drive.id }),
    });
    setExternalOpened(true);
    window.open(drive.application_url, "_blank", "noopener,noreferrer");
  }

  if (loading) return <div style={{ padding: 24 }}><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full mt-4" /></div>;
  if (error) return <div style={{ padding: 24 }}><EmptyState title="Could not load" description={error} action={<button onClick={load}>Retry</button>} /></div>;
  if (!drive) return <div style={{ padding: 24 }}><EmptyState title="Drive not found" description="This placement opportunity may not exist or is not published." /></div>;

  const isPublished = drive.status === "PUBLISHED";
  const deadlinePassed = drive.application_deadline ? new Date(drive.application_deadline) < new Date() : false;
  const alreadyApplied = !!app;
  const isEligible = elig?.status === "ELIGIBLE";
  const hasExternal = !!drive.application_url;
  const hasInternalForm = Array.isArray(drive.application_form_fields?.fields) && drive.application_form_fields.fields.length > 0;
  const canApply = isPublished && isEligible && !alreadyApplied && !deadlinePassed && (hasExternal || hasInternalForm);

  return (
    <div style={{ padding: 24, maxWidth: 900 }}>
      <a href="/student/placement" style={{ display: "inline-block", marginBottom: 12 }}>&larr; Back to placements</a>
      <h1>{drive.company_name}</h1>
      <h2>{drive.job_title}</h2>
      {app && <p style={{ background: "#eef", padding: 8, borderRadius: 6 }}>Application status: <strong>{app.status}</strong>{app.applied_at ? ` — applied ${app.applied_at}` : ""}</p>}
      {success && <p style={{ background: "#efe", padding: 8, borderRadius: 6 }}>Application submitted successfully. Status: {app?.status}</p>}

      {/* Company info */}
      <Card><CardHeader><CardTitle>Company information</CardTitle></CardHeader><CardContent>
        {drive.company_description && <p>{drive.company_description}</p>}
        {drive.industry && <p><strong>Industry:</strong> {drive.industry}</p>}
        {drive.website && <p><strong>Website:</strong> <a href={drive.website} target="_blank" rel="noreferrer">{drive.website}</a></p>}
        {drive.job_location && <p><strong>Location:</strong> {drive.job_location}</p>}
      </CardContent></Card>

      {/* Job info */}
      <Card style={{ marginTop: 12 }}><CardHeader><CardTitle>Job information</CardTitle></CardHeader><CardContent>
        <p><strong>Employment type:</strong> {drive.employment_type}</p>
        <p><strong>Package:</strong> {drive.package_min ?? "—"}–{drive.package_max ?? "—"} {drive.currency ?? "INR"}</p>
        {drive.internship_stipend != null && <p><strong>Internship stipend:</strong> {drive.internship_stipend}</p>}
        {drive.full_time_conversion && <p><strong>Full-time conversion:</strong> {drive.full_time_conversion}</p>}
        {drive.job_description && <p style={{ whiteSpace: "pre-wrap" }}>{drive.job_description}</p>}
      </CardContent></Card>

      {/* Eligibility */}
      <Card style={{ marginTop: 12 }}><CardHeader><CardTitle>Eligibility</CardTitle></CardHeader><CardContent>
        <p><strong>Eligible batches:</strong> {drive.eligible_batches?.join(", ") ?? "—"}</p>
        <p><strong>Eligible branches:</strong> {drive.eligible_branches?.join(", ") ?? "—"}</p>
        <p><strong>Minimum CGPA:</strong> {drive.min_cgpa ?? "—"}</p>
        <p><strong>Active backlogs allowed:</strong> {drive.active_backlogs_allowed ? "Yes" : "No"}</p>
        <p><strong>Historical backlogs allowed:</strong> {drive.historical_backlogs_allowed ? "Yes" : "No"}</p>
        {elig && <p style={{ marginTop: 8 }}><strong>Your eligibility:</strong> <span style={{ fontWeight: 700 }}>{elig.status}</span>{elig.failure_reasons?.length ? ` — ${elig.failure_reasons.join("; ")}` : ""}</p>}
        {!isPublished && <p style={{ color: "red" }}>This drive is not yet published.</p>}
        {deadlinePassed && <p style={{ color: "red" }}>Application deadline has passed.</p>}
        {!isEligible && elig && <p style={{ color: "red" }}>You are not eligible for this drive.</p>}
        {elig?.status === "DATA_UNAVAILABLE" && <p style={{ color: "orange" }}>Your academic records are incomplete — eligibility cannot be confirmed.</p>}
      </CardContent></Card>

      {/* Required documents */}
      <Card style={{ marginTop: 12 }}><CardHeader><CardTitle>Required documents</CardTitle></CardHeader><CardContent>
        {(drive.required_documents ?? []).length === 0 ? (
          <p><em>None specified.</em></p>
        ) : (
          <ol>
            {(drive.required_documents ?? []).map((doc, i) => <li key={i}>{doc}</li>)}
          </ol>
        )}
      </CardContent></Card>

      {/* Application info */}
      <Card style={{ marginTop: 12 }}><CardHeader><CardTitle>Application</CardTitle></CardHeader><CardContent>
        {drive.application_opens_at && <p><strong>Opens:</strong> {drive.application_opens_at}</p>}
        {drive.application_deadline && <p><strong>Deadline:</strong> {drive.application_deadline}</p>}
        <p><strong>Method:</strong> {hasExternal ? "External (company website)" : (hasInternalForm ? "Internal (UniversityOS form)" : "Not available")}</p>
      </CardContent></Card>

      {/* Action */}
      <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
        {canApply && !!hasExternal && (
          <Button onClick={openExternal} disabled={externalOpened}>{externalOpened ? "Link opened" : "Apply Now (External)"}</Button>
        )}
        {canApply && !hasExternal && !!hasInternalForm && (
          <Button onClick={() => { /* scroll to form */ }}>Apply Now (Internal)</Button>
        )}
        {!canApply && !alreadyApplied && (
          <Button disabled>Apply Now</Button>
        )}
        {alreadyApplied && <p style={{ fontSize: 12, color: "#666" }}>You have already applied. Status: {app?.status}.</p>}
      </div>

      {/* Internal form */}
      {canApply && !hasExternal && !!hasInternalForm && (
        <Card style={{ marginTop: 16 }}><CardHeader><CardTitle>Application form</CardTitle></CardHeader><CardContent>
          <form style={{ display: "grid", gap: 12 }} onSubmit={async (e) => {
            e.preventDefault();
            if (!validateForm(drive.application_form_fields)) return;
            await applyInternal();
          }}>
            {(drive.application_form_fields?.fields ?? []).map((f: any) => (
              <div key={f.name} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <label style={{ fontWeight: 600, fontSize: 13 }}>
                  {f.label ?? f.name}{f.required && <span style={{ color: "red" }}> *</span>}
                </label>
                {f.help && <small style={{ color: "#666" }}>{f.help}</small>}
                {renderField(f, formData, setFormData)}
                {formErrors[f.name] && <small style={{ color: "red" }}>{formErrors[f.name]}</small>}
              </div>
            ))}
            <Button type="submit" loading={submitting} disabled={submitting}>{submitting ? "Submitting…" : "Submit Application"}</Button>
          </form>
        </CardContent></Card>
      )}

      {!hasExternal && !hasInternalForm && (
        <p style={{ marginTop: 12, color: "#666" }}>No application method is configured for this drive. Please contact the TPO office.</p>
      )}
    </div>
  );
}

function renderField(f: any, formData: Record<string, any>, setFormData: (fn: (prev: Record<string, any>) => Record<string, any>) => void) {
  const v = formData[f.name];
  const onChange = (val: any) => setFormData(prev => ({ ...prev, [f.name]: val }));
  switch (f.type) {
    case "textarea":
      return <textarea value={v ?? ""} placeholder={f.placeholder} onChange={e => onChange(e.target.value)} style={{ width: "100%", minHeight: 80 }} />;
    case "select":
      return (
        <select value={v ?? ""} onChange={e => onChange(e.target.value)} style={{ padding: 6 }}>
          <option value="">Select…</option>
          {(f.options ?? []).map((o: string) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    case "radio":
      return (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(f.options ?? []).map((o: string) => (
            <label key={o} style={{ display: "flex", gap: 4, alignItems: "center" }}>
              <input type="radio" name={f.name} value={o} checked={v === o} onChange={() => onChange(o)} /> {o}
            </label>
          ))}
        </div>
      );
    case "checkbox":
      return <input type="checkbox" checked={!!v} onChange={e => onChange(e.target.checked)} />;
    case "number":
      return <Input type="number" value={v ?? ""} placeholder={f.placeholder} min={f.min} max={f.max} onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} />;
    case "email": case "url": case "date": case "text":
    default:
      return <Input type={f.type === "url" ? "url" : f.type === "email" ? "email" : f.type === "date" ? "date" : "text"} value={v ?? ""} placeholder={f.placeholder} maxLength={f.maxLength} onChange={e => onChange(e.target.value)} />;
  }
}
