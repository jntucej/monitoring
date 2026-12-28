"use client";
import { useState, useRef, useCallback } from "react";
import { Button, Input, Chip } from "@heroui/react";
import { Modal } from "@/components/ui/modal";
import { Upload, CheckCircle2, AlertCircle, X } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";

export interface UploadDialogProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  units: { id: string; name: string }[];
  topics: { id: string; name: string; unit_id: string | null }[];
  defaultUnitId?: string | null;
  defaultTopicId?: string | null;
  onUploaded: () => void;
}

const CATEGORIES = ["Lecture Notes", "Question Bank", "Syllabus", "Reference", "Video", "Other"];
const MAX_SIZE = 100 * 1024 * 1024; // 100MB

export function UploadDialog({ isOpen, onClose, spaceId, units, topics, defaultUnitId, defaultTopicId, onUploaded }: UploadDialogProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Lecture Notes");
  const [description, setDescription] = useState("");
  const [unitId, setUnitId] = useState<string>(defaultUnitId ?? "");
  const [topicId, setTopicId] = useState<string>(defaultTopicId ?? "");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const availableTopics = topics.filter((t) => (unitId ? t.unit_id === unitId : true));

  const addFiles = useCallback((incoming: File[]) => {
    setWarning(null);
    setError(null);
    setFiles((prev) => {
      const combined = [...prev, ...incoming];
      const seen = new Set<string>();
      return combined.filter((f) => {
        const key = `${f.name}-${f.size}-${f.lastModified}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });
  }, []);

  const removeFile = useCallback((idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) addFiles(Array.from(e.dataTransfer.files));
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) addFiles(Array.from(e.target.files));
  };

  const submit = async () => {
    if (files.length === 0 || !title) { setError("File and title are required."); return; }
    const tooBig = files.some((f) => f.size > MAX_SIZE);
    if (tooBig) { setError("File exceeds 100MB limit."); return; }
    setError(null); setWarning(null); setUploading(true); setProgress(0);

    const form = new FormData();
    form.append("spaceId", spaceId);
    form.append("title", title);
    form.append("category", category);
    if (description) form.append("description", description);
    if (unitId) form.append("unitId", unitId);
    if (topicId) form.append("topicId", topicId);
    files.forEach((f) => form.append("files", f));

    try {
      const res = await fetch("/api/resources/items", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: form,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.message ?? `Upload failed (HTTP ${res.status})`);
        return;
      }
      if (json?.warning) setWarning(json.warning);
      setProgress(100);
      setSuccess(true);
      onUploaded();
    } catch {
      setError("Network error during upload.");
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    setFiles([]); setTitle(""); setCategory("Lecture Notes"); setDescription("");
    setUnitId(defaultUnitId ?? ""); setTopicId(defaultTopicId ?? "");
    setError(null); setWarning(null); setSuccess(false); setProgress(0);
  };

  return (
    <Modal isOpen={isOpen} onClose={() => { reset(); onClose(); }} title="Upload Resource" size="lg">
      {success ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-action-success">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            <p className="text-sm font-semibold">Upload successful.</p>
          </div>
          {warning && <p className="text-xs text-action-warning">{warning}</p>}
          <Button color="primary" onPress={() => { reset(); onClose(); }}>Done</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            aria-label="Drop files or click to browse"
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
              dragging ? "border-action-primary bg-action-primary/5" : "border-border hover:border-action-primary/50"
            }`}
          >
            <input ref={inputRef} type="file" multiple className="hidden" onChange={onPick} />
            <Upload className="mx-auto mb-2 size-6 text-text-muted" aria-hidden="true" />
            <p className="text-sm">Drag & drop files here, or click to browse</p>
            <p className="text-xs text-text-muted mt-1">Max 100MB per file</p>
          </div>

          {files.length > 0 && (
            <ul className="space-y-1">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm bg-bg-elevated rounded px-2 py-1">
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-text-muted">{(f.size / 1024).toFixed(0)} KB</span>
                  <Button size="sm" variant="light" color="danger" className="size-6 p-0" onPress={() => removeFile(i)} aria-label="Remove file">
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <Input label="Title" value={title} onValueChange={setTitle} isRequired />
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">Unit (optional)</span>
            <select
              value={unitId}
              onChange={(e) => { setUnitId(e.target.value); setTopicId(""); }}
              className="h-9 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All units</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">Topic (optional)</span>
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All topics</option>
              {availableTopics.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">Description (optional)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-focus-ring"
            />
          </label>

          {uploading && (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-2 rounded bg-border">
                <div className="h-2 rounded bg-action-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
              <Chip size="sm">{progress}%</Chip>
            </div>
          )}

          {error && <p className="text-sm text-action-danger"><AlertCircle className="inline size-4 mr-1" aria-hidden="true" />{error}</p>}
          {warning && <p className="text-xs text-action-warning">{warning}</p>}

          <div className="flex gap-2">
            <Button color="primary" onPress={submit} isLoading={uploading} isDisabled={files.length === 0 || !title}>Upload</Button>
            <Button variant="flat" onPress={() => { reset(); onClose(); }}>Cancel</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
