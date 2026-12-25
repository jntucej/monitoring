// src/lib/tpo/extraction-validation.ts
// Zod schema + validation layer for AI-extracted circular data.
// Deterministic. Never guesses. Flags ambiguous/contradictory conditions
// for human review before any drive is created.
import { z } from "zod";

const PackageSchema = z.object({
  minimum: z.number().min(0).optional(),
  maximum: z.number().min(0).optional(),
  currency: z.string().default("INR"),
  period: z.enum(["annual", "monthly", "hourly"]).default("annual"),
}).strict().refine((d) => d.minimum == null || d.maximum == null || d.maximum >= d.minimum, {
  message: "package maximum < minimum (contradiction)",
  path: ["maximum"],
});

const ExtractionSchema = z.object({
  company_name: z.string().min(2),
  job_title: z.string().min(2),
  job_description: z.string().optional(),
  job_location: z.string().optional(),
  package: PackageSchema.optional(),
  eligible_branches: z.array(z.string()).optional(),
  eligible_batches: z.array(z.number().int().min(1900).max(2100)).optional(),
  minimum_cgpa: z.number().min(0).max(10).optional(),
  percentage_requirement: z.number().min(0).max(100).optional(),
  active_backlogs_allowed: z.boolean().optional(),
  historical_backlogs_allowed: z.boolean().optional(),
  education_gap_allowed: z.boolean().optional(),
  application_deadline: z.string().datetime().optional(),
  application_url: z.string().url().optional(),
  required_documents: z.array(z.string()).optional(),
  additional_conditions: z.string().optional(),
}).strict();

export interface ExtractionResult {
  valid: boolean;
  data: any;
  confidence: Record<string, number>; // field-level 0..1
  missing: string[];
  ambiguous: string[];
  contradictions: string[];
  errors: string[];
  method: "pdf_text" | "ocr_scanned";
  ocrConfidence: number;
  reviewRequired: boolean;
}

export function validateExtraction(
  raw: any,
  { method, ocrConfidence }: { method: "pdf_text" | "ocr_scanned"; ocrConfidence: number },
): ExtractionResult {
  const missing: string[] = [];
  const ambiguous: string[] = [];
  const contradictions: string[] = [];
  const errors: string[] = [];

  // ── Schema validation ─────────────────────────────────────────────
  const parsed = ExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join(".")}: ${issue.message}`);
    }
    // Even invalid, try to salvage what we can
  }

  const data = parsed.success ? parsed.data : raw;

  // ── Missing-field detection ───────────────────────────────────────
  const requiredFields = ["company_name", "job_title", "application_deadline", "application_url"];
  for (const f of requiredFields) {
    if (!data[f]) missing.push(f);
  }

  // ── Ambiguity detection ───────────────────────────────────────────
  const ac = String(data.additional_conditions ?? "");
  if (ac.match(/\bno backlog/i) && !data.active_backlogs_allowed && !data.historical_backlogs_allowed) {
    ambiguous.push("'no backlogs' — clarify whether this means active backlogs only or all historical backlogs");
  }
  if (ac.match(/\bminimum\b/i) && !data.minimum_cgpa) ambiguous.push("minimum percentage/CGPA mentioned but no numeric value captured");
  if (ac.match(/\bnil\b|\bnot specified\b/i)) ambiguous.push("condition marked nil/not specified — needs human confirmation");

  // ── Contradiction detection ───────────────────────────────────────
  if (data.package && data.package.maximum != null && data.package.minimum != null && data.package.maximum < data.package.minimum) {
    contradictions.push("package maximum is less than minimum");
  }
  if (data.active_backlogs_allowed === false && data.historical_backlogs_allowed === false && ac.match(/no backlog/i)) {
    // not a contradiction per se, but worth noting
  }
  if (data.minimum_cgpa != null && data.percentage_requirement != null) {
    contradictions.push("both minimum_cgpa and percentage_requirement present — confirm which governs");
  }

  // ── Date validation ───────────────────────────────────────────────
  if (data.application_deadline) {
    const d = new Date(data.application_deadline);
    if (isNaN(d.getTime())) {
      errors.push(`invalid application_deadline: ${data.application_deadline}`);
    } else if (d < new Date("2020-01-01") || d > new Date("2100-12-31")) {
      errors.push(`application_deadline out of plausible range: ${data.application_deadline}`);
    }
  }

  // ── Field-level confidence ────────────────────────────────────────
  const confidence: Record<string, number> = {};
  for (const k of Object.keys(data)) {
    if (k === "additional_conditions") continue;
    const v = data[k];
    confidence[k] = v == null || v === "" ? 0 : (method === "pdf_text" ? 0.9 : ocrConfidence);
  }

  // ── Review-required gate ──────────────────────────────────────────
  const reviewRequired =
    missing.length > 0 ||
    ambiguous.length > 0 ||
    contradictions.length > 0 ||
    errors.length > 0 ||
    method === "ocr_scanned" || // scanned text is never fully trusted
    ocrConfidence < 0.7;

  return { valid: parsed.success && missing.length === 0 && errors.length === 0, data, confidence, missing, ambiguous, contradictions, errors, method, ocrConfidence, reviewRequired };
}
