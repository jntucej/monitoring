"use client";
import React from "react";
import { Download, Edit2, Trash2 } from "lucide-react";
import { Button, Chip } from "@heroui/react";
import { ResourceTypeIcon, getResourceType } from "./ResourceTypeIcon";

export interface ResourcePreviewProps {
  resource: {
    id: string;
    title: string;
    original_name: string;
    category: string;
    size_bytes: number;
    content_type: string | null;
    uploaded_at: string;
    uploaded_by?: string | null;
  };
  onDownload?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

export function ResourcePreview({ resource, onDownload, onEdit, onDelete, canEdit = false, canDelete = false }: ResourcePreviewProps) {
  const type = getResourceType(resource.content_type, resource.original_name);
  const formattedSize = resource.size_bytes >= 1024 * 1024
    ? `${(resource.size_bytes / (1024 * 1024)).toFixed(1)} MB`
    : resource.size_bytes >= 1024
      ? `${Math.round(resource.size_bytes / 1024)} KB`
      : `${resource.size_bytes} B`;

  return (
    <div className="flex flex-col gap-4 border border-border rounded-lg bg-bg-surface p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <ResourceTypeIcon contentType={resource.content_type} name={resource.original_name} className="mt-0.5" />
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold">{resource.title}</h2>
          <p className="text-text-muted truncate">{resource.original_name}</p>
        </div>
        <div className="flex items-center gap-2">
          {onDownload && (
            <Button size="sm" onPress={onDownload} color="primary" className="flex items-center gap-1.5">
              <Download className="size-4" aria-hidden="true" /> Download
            </Button>
          )}
        </div>
      </div>

      <div className="border border-border rounded-lg bg-canvas h-64 flex items-center justify-center overflow-hidden relative">
        <div className="text-center">
          <ResourceTypeIcon contentType={resource.content_type} name={resource.original_name} className="size-16 mx-auto mb-3" />
          <Chip variant="flat" size="sm">{type.toUpperCase()}</Chip>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4 text-xs">
        <div className="border border-border rounded p-2">
          <p className="text-[10px] text-text-muted uppercase tracking-wider">Category</p>
          <p className="font-medium">{resource.category}</p>
        </div>
        <div className="border border-border rounded p-2">
          <p className="text-[10px] text-text-muted uppercase tracking-wider">Size</p>
          <p className="font-medium">{formattedSize}</p>
        </div>
        <div className="border border-border rounded p-2">
          <p className="text-[10px] text-text-muted uppercase tracking-wider">Uploaded</p>
          <p className="font-medium">{new Date(resource.uploaded_at).toLocaleDateString()}</p>
        </div>
        <div className="border border-border rounded p-2">
          <p className="text-[10px] text-text-muted uppercase tracking-wider">Location</p>
          <p className="font-medium">{resource.original_name.split(".").pop()?.toUpperCase() ?? "FILE"}</p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
        {onEdit && canEdit && (
          <Button size="sm" variant="light" onPress={onEdit}>
            <Edit2 className="size-4" aria-hidden="true" /> Edit metadata
          </Button>
        )}
        {onDelete && canDelete && (
          <Button size="sm" variant="light" color="danger" onPress={onDelete}>
            <Trash2 className="size-4" aria-hidden="true" /> Delete
          </Button>
        )}
      </div>
    </div>
  );
}
