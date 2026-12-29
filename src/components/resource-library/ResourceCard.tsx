"use client";
import React from "react";
import { Download, Edit2, Trash2 } from "lucide-react";
import { Button, Card, CardContent, CardFooter } from "@heroui/react";
import { ResourceTypeIcon, getResourceType } from "./ResourceTypeIcon";

export interface ResourceRowData {
  id: string;
  title: string;
  original_name: string;
  unit_id: string | null;
  topic_id: string | null;
  size_bytes: number;
  content_type: string | null;
  uploaded_at: string;
  uploaded_by?: string | null;
  category?: string;
}

export function ResourceCard({ resource, onDownload, onEdit, onDelete, canEdit = false, canDelete = false }: { resource: ResourceRowData; onDownload?: () => void; onEdit?: () => void; onDelete?: () => void; canEdit?: boolean; canDelete?: boolean }) {
  const type = getResourceType(resource.content_type, resource.original_name);
  const formattedSize = resource.size_bytes >= 1024 * 1024
    ? `${(resource.size_bytes / (1024 * 1024)).toFixed(1)} MB`
    : resource.size_bytes >= 1024
      ? `${Math.round(resource.size_bytes / 1024)} KB`
      : `${resource.size_bytes} B`;

  return (
    <Card className="overflow-hidden border border-border hover:border-action-primary/50 transition-colors">
      <CardContent className="p-3 space-y-2">
        <div className="flex items-start gap-2">
          <ResourceTypeIcon contentType={resource.content_type} name={resource.original_name} className="mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm leading-snug truncate" title={resource.title}>{resource.title}</p>
            <p className="text-[11px] text-text-muted">{resource.original_name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <span>{type.toUpperCase()}</span>
          <span className="w-px h-3 bg-text-muted mx-1" aria-hidden="true" />
          <span>{resource.original_name.split(".").pop()?.toUpperCase() ?? "FILE"}</span>
          <span className="w-px h-3 bg-text-muted mx-1" aria-hidden="true" />
          <span>{formattedSize}</span>
        </div>
      </CardContent>
      <CardFooter className="pt-1.5 pb-2">
        <div className="flex gap-2">
          {onDownload && (
            <Button size="sm" onPress={onDownload} variant="primary" className="flex-1" aria-label={`Download ${resource.title}`}>
              <Download className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          {onEdit && canEdit && (
            <Button size="sm" variant="secondary" onPress={onEdit} className="size-8" aria-label={`Edit ${resource.title}`}>
              <Edit2 className="size-4" aria-hidden="true" />
            </Button>
          )}
          {onDelete && canDelete && (
            <Button size="sm" variant="danger" onPress={onDelete} className="size-8" aria-label={`Delete ${resource.title}`}>
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}

export function ResourceRow({ resource, onDownload, onEdit, onDelete, canEdit = false, canDelete = false }: { resource: ResourceRowData; onDownload?: () => void; onEdit?: () => void; onDelete?: () => void; canEdit?: boolean; canDelete?: boolean }) {
  const formattedSize = resource.size_bytes >= 1024 * 1024
    ? `${(resource.size_bytes / (1024 * 1024)).toFixed(1)} MB`
    : resource.size_bytes >= 1024
      ? `${Math.round(resource.size_bytes / 1024)} KB`
      : `${resource.size_bytes} B`;

  return (
    <div className="flex items-center gap-2 border-b border-border py-2 hover:bg-bg-elevated transition-colors">
      <ResourceTypeIcon contentType={resource.content_type} name={resource.original_name} className="mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm leading-snug">{resource.title}</p>
        <p className="text-[11px] text-text-muted">{resource.original_name}</p>
        <p className="text-[11px] text-text-muted">{resource.category}</p>
      </div>
      <div className="hidden sm:block text-[11px] text-text-muted whitespace-nowrap">{formattedSize}</div>
      <div className="flex items-center gap-1">
        {onDownload && (
          <Button size="sm" variant="secondary" onPress={onDownload} className="size-7" aria-label="Download" isDisabled={false}>
            <Download className="size-4" aria-hidden="true" />
          </Button>
        )}
        {onEdit && canEdit && (
          <Button size="sm" variant="secondary" onPress={onEdit} className="size-7" aria-label="Edit">
            <Edit2 className="size-4" aria-hidden="true" />
          </Button>
        )}
        {onDelete && canDelete && (
          <Button size="sm" variant="danger" onPress={onDelete} className="size-7" aria-label="Delete">
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}
