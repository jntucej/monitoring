"use client";

/**
 * Upload stage — provide the source payload (CSV file or JSON paste).
 *
 * Presentation only. Reads the file text and hands it to the orchestrator,
 * which runs the adapter's parse step. The raw text is held in React state
 * only — never written to localStorage (data-integrity gate). No domain
 * validation happens here; the server is the authority.
 */

import { useRef, useState } from "react";
import { FileUp, FileJson, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ImportSource, UploadInput } from "../shared/types";

const ACCEPT: Record<ImportSource, string> = {
  "academic-config": ".json,application/json",
  students: ".csv,text/csv",
  staff: ".csv,text/csv",
};

export interface UploadProps {
  source: ImportSource;
  loading: boolean;
  error: string | null;
  onSubmit: (input: UploadInput) => void;
  onBack: () => void;
}

export function Upload({ source, loading, error, onSubmit, onBack }: UploadProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState("");
  const isJson = source === "academic-config";

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      onSubmit({
        fileName: file.name,
        contentType: file.type || (isJson ? "application/json" : "text/csv"),
        text: String(reader.result ?? ""),
      });
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-4" data-testid="wizard-upload">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
            {isJson ? <FileJson className="h-4 w-4" /> : <FileUp className="h-4 w-4" />}
            {isJson ? "Upload a JSON configuration" : "Upload a CSV file"}
          </div>

          <div
            className="rounded-lg border border-dashed border-border p-6 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
          >
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT[source]}
              className="hidden"
              data-testid="wizard-file-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <Button
              variant="secondary"
              onClick={() => fileRef.current?.click()}
              disabled={loading}
              data-testid="wizard-choose-file"
            >
              Choose file
            </Button>
            <p className="mt-2 text-xs text-text-secondary">
              or drag &amp; drop — {isJson ? "JSON" : "CSV"} only
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="wizard-paste" className="block text-xs font-medium text-text-secondary">
              …or paste {isJson ? "JSON" : "CSV"} directly
            </label>
            <textarea
              id="wizard-paste"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              rows={6}
              placeholder={isJson ? '{ "regulations": [ … ] }' : "roll_no,name,email\n101,Alice,alice@example.com"}
              className="w-full rounded-md border border-border bg-bg-base p-3 font-mono text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              data-testid="wizard-paste-input"
            />
            <Button
              onClick={() =>
                onSubmit({
                  fileName: isJson ? "pasted.json" : "pasted.csv",
                  contentType: isJson ? "application/json" : "text/csv",
                  text: pasted,
                })
              }
              disabled={loading || !pasted.trim()}
              loading={loading}
              data-testid="wizard-use-pasted"
            >
              {loading ? "Parsing…" : "Parse & continue"}
            </Button>
          </div>

          {error && (
            <div
              className="flex items-start gap-2 rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger"
              role="alert"
              data-testid="wizard-upload-error"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Button variant="ghost" onClick={onBack} data-testid="wizard-upload-back">
        ← Back
      </Button>
    </div>
  );
}
