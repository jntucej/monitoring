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
import { getAuthHeaders } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { useCatalog } from "@/hooks/useCatalog";
import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import {
  FacultyAlert,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

type JsonSchema = {
  type?: string;
  required?: string[];
  properties?: Record<
    string,
    {
      type?: string;
      title?: string;
      minimum?: number;
      maximum?: number;
      enum?: string[];
      const?: string;
    }
  >;
};

interface SchemaFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  formKey: string;
  onSubmitted?: () => void;
  initial?: Record<string, string>;
}

const FIELD_CLASS =
  "min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

function FieldInput({
  prop,
  value,
  onChange,
}: {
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
        className={FIELD_CLASS}
      >
        <option value="">— select —</option>
        {enumVals.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    );
  }
  if (type === "integer" || type === "number") {
    return (
      <input
        type="number"
        inputMode="decimal"
        value={value}
        min={minimum}
        max={maximum}
        onChange={(e) => onChange(e.target.value)}
        placeholder={title}
        className={FIELD_CLASS}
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
        className={`${FIELD_CLASS} min-h-24 py-2`}
      />
    );
  }
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={title}
      className={FIELD_CLASS}
    />
  );
}

export function SchemaFormDrawer({
  isOpen,
  onClose,
  formKey,
  onSubmitted,
  initial,
}: SchemaFormDrawerProps) {
  const { catalog } = useCatalog(true);
  const formSchema = (catalog?.facultyGatekeeper?.formSchemas ?? []).find(
    (f) => f.key === formKey,
  );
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
      setResult({
        ok: true,
        message: json.data?.accepted
          ? "Relayed — outbox event queued."
          : "Accepted.",
      });
      invalidateApiCache("/api/faculty/state/gatekeeper");
      onSubmitted?.();
      setTimeout(() => onClose(), 900);
    } else {
      setResult({
        ok: false,
        message: json.message ?? `Relay failed (${res.status}).`,
      });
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
          <FacultyAlert tone={result.ok ? "success" : "danger"}>
            <span className="inline-flex items-center gap-2">
              {result.ok ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-4" aria-hidden="true" />
              )}
              {result.message}
            </span>
          </FacultyAlert>
        )}

        {propKeys.length === 0 && (
          <FacultyAlert tone="warning">
            No catalog form schema found for{" "}
            <code className="font-mono">{formKey}</code>.
          </FacultyAlert>
        )}

        {propKeys.map((k) => {
          const isRequired = required.includes(k);
          return (
            <div key={k}>
              <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                {(properties[k] as { title?: string })?.title ?? k}
                {isRequired && (
                  <span className="ml-1 text-action-danger" aria-hidden="true">
                    *
                  </span>
                )}
              </label>
              <FieldInput
                prop={properties[k]}
                value={merged[k] ?? ""}
                onChange={(v) => setValues((p) => ({ ...p, [k]: v }))}
              />
            </div>
          );
        })}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            className={facultyButtonClass("ghost", "md")}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={facultyButtonClass("primary", "md")}
            onClick={submit}
            disabled={submitting || missing.length > 0 || propKeys.length === 0}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            ) : null}
            {missing.length > 0
              ? `Complete ${missing.length} required`
              : "Submit & Relay"}
          </button>
        </div>
      </div>
    </Drawer>
  );
}
