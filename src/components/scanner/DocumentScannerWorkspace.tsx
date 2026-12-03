"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthHeaders } from "@/lib/utils";
import { FileText, Sparkles, CheckCircle2, Loader2 } from "lucide-react";

interface ExtractedField {
  targetTable: string;
  targetField: string;
  extractedValue: string;
  confidence: number;
  sourceQuote: string;
  action: string;
}

export function DocumentScannerWorkspace() {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [fields, setFields] = useState<ExtractedField[]>([]);
  const [batchId, setBatchId] = useState<string | null>(null);

  const handleScan = async () => {
    if (!title || !text) return;
    setLoading(true);
    try {
      const res = await fetch("/api/scans/extract", {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
          "x-csrf-token": "csrf",
        },
        body: JSON.stringify({ documentTitle: title, rawText: text }),
      });
      const j = await res.json();
      if (res.ok && j.success) {
        setFields(j.data.fields ?? []);
        setBatchId(j.data.batchId);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border border-border bg-bg-surface">
      <CardHeader>
        <CardTitle className="text-sm font-bold text-text-primary flex items-center gap-2">
          <FileText className="h-4 w-4 text-action-primary" /> Document Scanner &amp; Auto-Extractor
        </CardTitle>
        <p className="text-xs text-text-muted">Upload or paste circulars, rules, or notices to automatically extract structured updates.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <input
            type="text"
            placeholder="Document Title (e.g. JNTUH Circular 2027 Attendance Condonation)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-md border border-border bg-bg-base px-3 py-2 text-xs text-text-primary"
          />
          <textarea
            rows={5}
            placeholder="Paste circular text here..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-md border border-border bg-bg-base p-3 text-xs text-text-primary font-mono"
          />
          <Button size="sm" onClick={handleScan} disabled={loading || !title || !text}>
            {loading && <Loader2 className="h-3 w-3 animate-spin mr-1.5" />}
            <Sparkles className="h-3 w-3 mr-1.5" /> Extract Fields &amp; Rules
          </Button>
        </div>

        {fields.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-border">
            <h4 className="text-xs font-bold text-text-primary">Extraction Batch: {batchId}</h4>
            <div className="space-y-2">
              {fields.map((f, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-bg-base border border-border flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-text-primary font-mono">{f.targetTable}.{f.targetField}</span>
                      <Badge variant="entry" className="text-[10px]">Confidence: {(f.confidence * 100).toFixed(0)}%</Badge>
                    </div>
                    <p className="text-xs text-text-secondary font-medium">Proposed Value: {f.extractedValue}</p>
                    <p className="text-[11px] text-text-muted italic">&ldquo;{f.sourceQuote}&rdquo;</p>
                  </div>
                  <Button size="sm" variant="secondary" className="h-7 text-xs">
                    Apply &amp; Approve
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
