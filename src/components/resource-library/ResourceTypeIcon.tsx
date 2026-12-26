"use client";
import React from "react";
import { FileText, File, Image, Video, Archive, Link2, Presentation, Table2 } from "lucide-react";

export type ResourceType = "pdf" | "doc" | "docx" | "ppt" | "pptx" | "xls" | "xlsx" | "image" | "video" | "zip" | "link" | "other";

export function getResourceType(contentType?: string | null, name?: string): ResourceType {
  const ct = (contentType ?? "").toLowerCase();
  const n = (name ?? "").toLowerCase();
  if (ct.includes("pdf") || n.endsWith(".pdf")) return "pdf";
  if (ct.includes("presentation") || n.endsWith(".pptx") || n.endsWith(".ppt")) return "ppt";
  if (ct.includes("spreadsheet") || ct.includes("excel") || n.endsWith(".xlsx") || n.endsWith(".xls")) return "xls";
  if (ct.includes("word") || n.endsWith(".docx") || n.endsWith(".doc")) return "doc";
  if (ct.startsWith("image/")) return "image";
  if (ct.startsWith("video/")) return "video";
  if (ct.includes("zip") || ct.includes("archive") || n.endsWith(".zip")) return "zip";
  if (ct.includes("link") || n.startsWith("http")) return "link";
  return "other";
}

const TYPE_CONFIG: Record<ResourceType, { icon: React.ReactNode; color: string; label: string }> = {
  pdf: { icon: <FileText className="size-5" />, color: "text-red-600", label: "PDF" },
  doc: { icon: <File className="size-5" />, color: "text-blue-600", label: "DOC" },
  docx: { icon: <File className="size-5" />, color: "text-blue-600", label: "DOCX" },
  ppt: { icon: <Presentation className="size-5" />, color: "text-orange-600", label: "PPT" },
  pptx: { icon: <Presentation className="size-5" />, color: "text-orange-600", label: "PPTX" },
  xls: { icon: <Table2 className="size-5" />, color: "text-green-600", label: "XLS" },
  xlsx: { icon: <Table2 className="size-5" />, color: "text-green-600", label: "XLSX" },
  image: { icon: <Image className="size-5" />, color: "text-purple-600", label: "Image" },
  video: { icon: <Video className="size-5" />, color: "text-pink-600", label: "Video" },
  zip: { icon: <Archive className="size-5" />, color: "text-yellow-600", label: "ZIP" },
  link: { icon: <Link2 className="size-5" />, color: "text-cyan-600", label: "Link" },
  other: { icon: <File className="size-5" />, color: "text-text-muted", label: "File" },
};

export function ResourceTypeIcon({ contentType, name, className }: { contentType?: string | null; name?: string; className?: string }) {
  const type = getResourceType(contentType, name);
  const cfg = TYPE_CONFIG[type];
  return (
    <span className={`inline-flex items-center justify-center shrink-0 ${cfg.color} ${className ?? ""}`} aria-label={cfg.label}>
      {cfg.icon}
    </span>
  );
}

export function ResourceTypeBadge({ contentType, name }: { contentType?: string | null; name?: string }) {
  const type = getResourceType(contentType, name);
  const cfg = TYPE_CONFIG[type];
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-bg-elevated text-text-secondary border border-border">
      {cfg.label}
    </span>
  );
}
