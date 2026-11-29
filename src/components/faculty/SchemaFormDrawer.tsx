// src/components/faculty/SchemaFormDrawer.tsx
//
// The single HeroUI Drawer renderer for every faculty form. Reads
// catalog facultyGatekeeper.formSchemas[formKey], compiles the runtime
// required-fields rules from json_schema, and submits to
// POST /api/faculty/forms/submit. New fields in 2029 are a DB row, not a
// frontend deploy.

"use client";

import React, { useMemo, useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { useCatalog } from "@/hooks/useCatalog";
import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

type JsonSchema = {
  type?: string;
  required?: string[];
  properties?: Record<string, { type?: string; title?: string; minimum?: number; maximum?: number; enum?: string[]; const?: string }>;
};

interface SchemaFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  formKey: string;
  onSubmitted?: () => void;
  initial?: Record<string, string>;
}

function FieldInput({ prop, value, onChange }: {
  prop: Record<string, unknown>;
  value: string;
  onChange: (v: string) => void;
}) {
  const type = (prop as { type?: string }).type;
  const title = (prop as { title?: string }).title ?? "";
  const enumVals = (prop as { enum?: string[] }).enum;
  const minimum = (prop as { minimum?: number }).minimum;
  const maximum = (prop as { maximum?: number }).maximum;

  if (enumVals) {
    return (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
      >
        <option value="">— select —</option>
        {enumVals.map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
    );
  }
  if (type === "integer" || type === "number") {
    return (
      <Input
        type="number"
        value={value}
        min={minimum}
        max={maximum}
        onChange={(e) => onChange(e.target.value)}
        placeholder={title}
      />
    );
  }
  if (type === "string" && title.toLowerCase().includes("note")) {
    return (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        placeholder={title}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
      />
    );
  }
  return <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={title} />;
}

export function SchemaFormDrawer({ isOpen, onClose, formKey, onSubmitted, initial }: SchemaFormDrawerProps) {
  const { catalog } = useCatalog(true);
  const formSchema = (catalog?.facultyGatekeeper?.formSchemas ?? []).find((f) => f.key === formKey);
  const jsonSchema = (formSchema?.jsonSchema ?? {}) as JsonSchema;
  const required = jsonSchema.required ?? [];
  const properties = jsonSchema.properties ?? {};

  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const merged = useMemo(() => ({ ...initial, ...values }), [initial, values]);

  const missing = required.filter((k) => !merged[k]);

  const submit = async () => {
    if (missing.length > 0) return;
    setSubmitting(true);
    setResult(null);
    const res = await fetch("/api/faculty/forms/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({ formKey, values: merged }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (res.ok) {
      setResult({ ok: true, message: json.data?.accepted ? "Relayed — outbox event queued." : "Accepted." });
      invalidateApiCache("/api/faculty/state/gatekeeper");
      onSubmitted?.();
      setTimeout(() => onClose(), 900);
    } else {
      setResult({ ok: false, message: json.message ?? `Relay failed (${res.status}).` });
    }
  };

  const propKeys = Object.keys(properties);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={formSchema?.name ?? formKey}
      placement="right"
      className="max-w-md"
    >
      <div className="space-y-4 p-1">
        {result && (
          <div
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium",
              result.ok
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                : "bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
            )}
          >
            {result.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {result.message}
          </div>
        )}

        {propKeys.length === 0 && (
          <div className="rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
            No catalog form schema found for <code className="font-mono">{formKey}</code>.
          </div>
        )}

        {propKeys.map((k) => {
          const isRequired = required.includes(k);
          return (
            <div key={k}>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                {(properties[k] as { title?: string })?.title ?? k}
                {isRequired && <span className="ml-1 text-rose-500">*</span>}
              </label>
              <FieldInput prop={properties[k]} value={merged[k] ?? ""} onChange={(v) => setValues((p) => ({ ...p, [k]: v }))} />
            </div>
          );
        })}

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={submit} disabled={submitting || missing.length > 0 || propKeys.length === 0}>
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {missing.length > 0 ? `Complete ${missing.length} required` : "Submit & Relay"}
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
