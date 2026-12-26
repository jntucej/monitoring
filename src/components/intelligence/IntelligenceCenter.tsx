"use client";
//
// Intelligence Center — the reusable shell that hosts all 14 panels with a
// shared document / change-set / execution context. Panels read real engine
// state through the sysadmin BFF; switching the active document cascades
// to every panel. Nothing here fabricates data.
//
import * as React from "react";
import { Tabs } from "@/components/ui/tabs";
import { UploadCenter } from "./UploadCenter";
import { DocumentReviewStudio } from "./DocumentReviewStudio";
import {
  DocumentExplorer,
  ProcessingDashboard,
  EvidenceViewer,
  ExtractedDataInspector,
  ModuleMapping,
  ValidationFindings,
  ConfigurationPreview,
  BeforeAfterDiff,
  ApprovalInbox,
  ExecutionConfirmation,
  ExecutionResults,
  AuditHistory,
  SchemaRegistry,
  IntelligenceAdministration,
} from "./panels";

type PanelId =
  | "upload" | "explorer" | "review" | "processing" | "evidence" | "extracted"
  | "mapping" | "validation" | "config" | "diff" | "approvals"
  | "execute" | "results" | "audit" | "schema" | "admin";

export function IntelligenceCenter() {
  const [docId, setDocId] = React.useState<string | null>(null);
  const [csId, setCsId] = React.useState<string | null>(null);
  const [execId, setExecId] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<PanelId>("upload");

  // The BFF exposes a document list at /?resource=approvals and per-doc
  // resources; when no doc is selected, the doc-scoped panels show an honest
  // empty state and the operator picks one from the explorer/upload.
  const renderPanel = (): React.ReactNode => {
    switch (tab) {
      case "upload": return <UploadCenter onUploaded={(docId: string) => { setDocId(docId); setTab("review"); }} />;
      case "explorer": return <DocumentExplorer docId={docId ?? undefined} onSelect={setDocId} />;
      case "review": return <DocumentReviewStudio docId={docId ?? undefined} csId={csId ?? undefined} />;
      case "processing": return <ProcessingDashboard docId={docId ?? undefined} />;
      case "evidence": return <EvidenceViewer docId={docId ?? undefined} />;
      case "extracted": return <ExtractedDataInspector docId={docId ?? undefined} />;
      case "mapping": return <ModuleMapping docId={docId ?? undefined} onMapped={() => setTab("diff")} />;
      case "validation": return <ValidationFindings docId={docId ?? undefined} />;
      case "config": return <ConfigurationPreview />;
      case "diff": return <BeforeAfterDiff csId={csId ?? undefined} />;
      case "approvals": return <ApprovalInbox onDecide={() => setTab("approvals")} />;
      case "execute": return <ExecutionConfirmation csId={csId ?? undefined} onExecuted={(e) => { setExecId(e || null); setTab("results"); }} />;
      case "results": return <ExecutionResults execId={execId ?? undefined} />;
      case "audit": return <AuditHistory docId={docId ?? undefined} />;
      case "schema": return <SchemaRegistry />;
      case "admin": return <IntelligenceAdministration />;
      default: return null;
    }
  };

  const TABS: Array<{ id: PanelId; label: string; group: string }> = [
    { id: "upload", label: "Upload", group: "Ingest" },
    { id: "explorer", label: "Explorer", group: "Ingest" },
    { id: "review", label: "Review Studio", group: "Review" },
    { id: "processing", label: "Processing", group: "Pipeline" },
    { id: "evidence", label: "OCR & Evidence", group: "Pipeline" },
    { id: "extracted", label: "Extracted Data", group: "Pipeline" },
    { id: "mapping", label: "Module Mapping", group: "Mapping" },
    { id: "validation", label: "Validation", group: "Mapping" },
    { id: "config", label: "Configuration", group: "Mapping" },
    { id: "diff", label: "Before/After", group: "Review" },
    { id: "approvals", label: "Approval Inbox", group: "Review" },
    { id: "execute", label: "Execute", group: "Execution" },
    { id: "results", label: "Results", group: "Execution" },
    { id: "audit", label: "Audit", group: "Governance" },
    { id: "schema", label: "Schema Registry", group: "Governance" },
    { id: "admin", label: "Administration", group: "Governance" },
  ];

  return (
    <div className="flex min-h-full flex-col gap-6">
      <header>
        <h1 className="text-lg font-bold tracking-tight text-text-primary">Intelligence Center</h1>
        <p className="mt-1 max-w-2xl text-xs text-text-muted">
          Document Intelligence Engine — ingest, process, map, review and execute with verified
          outcomes. All data is live from the engine; untrusted document content is never executed.
        </p>
      </header>

      <div className="surface-card rounded-xl p-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as PanelId)}>
          <Tabs.List aria-label="Intelligence panels">
            {TABS.map((t) => (
              <Tabs.Tab key={t.id} value={t.id}>{t.label}</Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
        <div className="mt-4 min-h-[280px]">{renderPanel()}</div>
      </div>
    </div>
  );
}
