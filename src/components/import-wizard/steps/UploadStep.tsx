// Stage 2 — Upload: file or JSON payload with malformed-file feedback.
"use client";

import { useRef, useState, type DragEvent, type ReactElement } from "react";
import { Button } from "@/components/ui/button";

interface UploadStepProps {
  busy: boolean;
  error: string | null;
  disabled: boolean;
  onParse: (fileName: string, contentType: string, text: string) => void;
  onBack: () => void;
}

export function UploadStep({ busy, error, disabled, onParse, onBack }: UploadStepProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);

  async function handleFile(file: File | undefined | null) {
    if (!file || disabled) return;
    if (file.size > 25 * 1024 * 1024) {
      setPasteError("File is too large (max 25 MB).");
      return;
    }
    setPasteError(null);
    const text = await file.text();
    const isJson = /\.json$/i.test(file.name) || file.type === "application/json";
    onParse(file.name, isJson ? "application/json" : "text/csv", text);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (disabled) return;
    void handleFile(e.dataTransfer.files?.[0]);
  }

  function submitPaste() {
    if (!paste.trim()) {
      setPasteError("Paste a JSON payload first.");
      return;
    }
    setPasteError(null);
    onParse("pasted.json", "application/json", paste);
  }

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold text-foreground">Upload a file or paste a payload</h2>

      <div
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-elevated px-4 py-8 text-center"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="sr-only"
          id="import-file"
          disabled={disabled}
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <label htmlFor="import-file" className="cursor-pointer text-sm font-medium text-action-primary">
          Choose a file
        </label>
        <p className="text-xs text-text-muted">CSV for students/staff, JSON for academic configuration. Max 25 MB.</p>
      </div>

      <div className="space-y-2">
        <label htmlFor="import-paste" className="text-sm font-medium text-foreground">
          Or paste a JSON payload (academic configuration)
        </label>
        <textarea
          id="import-paste"
          rows={4}
          value={paste}
          disabled={disabled}
          onChange={(e) => setPaste(e.target.value)}
          placeholder='{"regulations": [...], "courses": [...]}'
          className="w-full rounded-lg border border-border bg-elevated px-3 py-2 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary disabled:opacity-60"
        />
        <div className="flex items-center gap-2">
          <Button onClick={submitPaste} isPending={busy} disabled={disabled} loading={busy}>
            Parse JSON
          </Button>
          {pasteError && <span role="alert" className="text-xs text-action-danger">{pasteError}</span>}
        </div>
      </div>

      {(error || (paste && pasteError)) && (
        <div role="alert" className="rounded-lg border border-action-danger/40 bg-action-danger/10 px-3 py-2 text-sm text-action-danger">
          {error ?? pasteError}
        </div>
      )}

      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} disabled={busy}>Back</Button>
        <span className="text-xs text-text-muted">Parsing is read-only; nothing is committed yet.</span>
      </div>
    </div>
  );
}