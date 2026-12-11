"use client";
import React, { useState } from "react";
import { RolePresenceSunburst, ReconciliationDivergingBar, DepartmentPresenceBars } from "./RolePresenceSunburst";

export interface InspectorLevel {
  label: string;
  kind: "department" | "category" | "candidate" | "timeline" | "event";
  id: string;
}

/** Multi-level slide-over drawer: Department/Category -> Candidate -> Daily timeline -> Gate event. */
export function StackablePresenceInspector({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 bg-black/40" onClick={onClose} aria-label="Close inspector" />
      <div className="relative h-full w-full max-w-2xl overflow-y-auto bg-bg-base p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function usePresenceInspector() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState<React.ReactNode>(null);
  return {
    open,
    title,
    body,
    show: (t: string, b: React.ReactNode) => { setTitle(t); setBody(b); setOpen(true); },
    close: () => setOpen(false),
  };
}
