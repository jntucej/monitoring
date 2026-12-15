// model-runtime/index.ts
// Public surface of the 3-model AI layer. Wires config + backend + manager and
// exposes the two high-level entry points the app calls:
//   - routeConversation(...)  -> M1
//   - runDocumentPipeline(...) -> M2 (OCR, only if scanned) -> M3 (doc intel)
//
// The Ollama backend implements start/stop as Ollama /api/load + /api/unload so
// a stopped worker genuinely releases its resident memory (the core
// resource-efficiency requirement).

import { loadConfig, type AiConfig } from "./config";
import { ModelManager, type WorkerName, type WorkerBackend } from "./manager";
import { AiResourceManager, type Priority } from "./resource-manager";
import { ConversationWorker } from "./conversation/index";
import { runOcr, hasUsableTextLayer } from "./ocr/index";
import { DocumentIntelligenceWorker } from "./document-intelligence/index";
import { parseToolAction, type ToolAction, type ToolSpec } from "./schemas/m1";
import type { DocumentExtraction } from "./schemas/doc";
import { log } from "./logger";

const logger = log("ai-runtime");

/**
 * On-demand residency (OLLAMA_KEEP_ALIVE=0 on the host): a model stays
 * resident ONLY for the active lease window. Every inference request under a
 * lease carries a finite keep_alive so multi-request jobs do not re-cold-start
 * between calls; when the lease ends (or the job errors/cancels) the manager's
 * idle-stop / explicit stop issues a keep_alive:0 no-op generate that evicts
 * the model. Default lease window: 120s (M1), 180s (M3) — an abandoned lease
 * therefore self-releases within the window with no live process.
 */
function leaseKeepAliveSec(model: "m1" | "m3"): number {
  const key = model === "m1" ? "AI_M1_LEASE_KEEP_ALIVE_S" : "AI_M3_LEASE_KEEP_ALIVE_S";
  const dflt = model === "m1" ? 120 : 180;
  const v = process.env[key];
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : dflt;
}

export class OllamaBackend implements WorkerBackend {
  constructor(private cfg: AiConfig) {}
  private modelFor(n: WorkerName): string {
    return n === "m1" ? this.cfg.m1.model : this.cfg.m3.model;
  }
  private urlFor(n: WorkerName): string {
    return n === "m1" ? this.cfg.m1.url : this.cfg.m3.url;
  }

  async start(n: WorkerName): Promise<number> {
    const t0 = Date.now();
    // Ollama has no explicit "load"; hitting /api/generate with keep_alive:0
    // does a health probe + cold start (loads weights into RAM) but does NOT
    // pin the model past the next request — residency is controlled by the
    // per-request keep_alive in the actual inference calls (see
    // leaseKeepAliveSec), so a warm-up request alone never leaves a model
    // resident. We record the wall time as the start metric.
    await fetch(`${this.urlFor(n)}/api/tags`); // health probe
    if (n === "m1" || n === "m3") {
      await fetch(`${this.urlFor(n)}/api/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: this.modelFor(n), prompt: "", keep_alive: 0, stream: false }),
      }).catch(() => {});
    }
    return Date.now() - t0;
  }

  async stop(n: WorkerName): Promise<void> {
    // Release resident memory: unload the model. OCR (m2) is a per-burst
    // process — nothing to unload; the child is already killed after the batch.
    if (n === "m2") return;
    // Ollama >= 0.35 removed /api/unload. The supported way to force an
    // immediate unload is a no-op generate with keep_alive: 0 — the model is
    // evicted as soon as that request completes. We send an empty prompt so
    // no tokens are generated (fast, no cost), just enough to pin+release.
    await fetch(`${this.urlFor(n)}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: this.modelFor(n), prompt: "", keep_alive: 0, stream: false }),
    }).catch(() => {});
  }

  isResident(n: WorkerName): boolean {
    // Ollama keeps the model resident until unloaded. We track it ourselves.
    return false;
  }

  async run<T>(n: WorkerName, job: () => Promise<T>): Promise<T> {
    void n;
    return job();
  }
}

/** A backend that tracks residency itself (used by tests + the real manager). */
export class TrackingOllamaBackend extends OllamaBackend {
  private resident = new Set<WorkerName>();
  override isResident(n: WorkerName): boolean {
    return this.resident.has(n);
  }
  override async start(n: WorkerName): Promise<number> {
    const ms = await super.start(n);
    this.resident.add(n);
    return ms;
  }
  override async stop(n: WorkerName): Promise<void> {
    await super.stop(n);
    this.resident.delete(n);
  }
}

export interface AiRuntime {
  config: AiConfig;
  routeConversation(
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    tools?: ToolSpec[],
    priority?: Priority,
  ): Promise<ToolAction | { reply: string }>;
  runDocumentPipeline(input: {
    pdf: Buffer;
    /** Pre-extracted text layer, when the PDF is digital. */
    textLayer?: string;
    metadata?: Record<string, unknown>;
    schemaFields?: string[];
  }, priority?: Priority): Promise<{ ocr: unknown; doc: DocumentExtraction; usedOcr: boolean }>;
  /** Demand-aware resource manager (spec §8/§16/§17): memory-pressure + leases. */
  resource: AiResourceManager;
  health(): import("./manager.js").WorkerHealth[];
  /** Resource-manager snapshot (pressure, leases, eviction) for the ops UI. */
  aiStatus(): ReturnType<AiResourceManager["status"]>;
  stopAll(): Promise<void>;
}

export function createAiRuntime(env: NodeJS.ProcessEnv = process.env): AiRuntime {
  const cfg = loadConfig(env);
  const backend = new TrackingOllamaBackend(cfg);
  // §8: the resource manager decides the idle-timeout per host RAM pressure,
  // so the manager no longer uses a single fixed idleMs for heavy workers.
  const resource = new AiResourceManager();
  const manager = new ModelManager(
    backend,
    (n) => {
      // M1 stays on its own (longer, warm) timer; M2/M3 follow memory pressure.
      return n === "m1" ? cfg.m1IdleStopMs : resource.effectiveIdleMs(n as "m2" | "m3");
    },
    cfg.serializedDoc,
  );
  const convo = new ConversationWorker(cfg);
  const docIntel = new DocumentIntelligenceWorker(cfg);

  return {
    config: cfg,
    resource,
    async routeConversation(messages, tools, priority = "P1") {
      // Under an active lease every M1 call pins the model for a finite
      // window so a multi-request job does not re-cold-start between calls;
      // the manager's idle-stop / explicit stop releases it (keep_alive:0).
      const ka = leaseKeepAliveSec("m1");
      return manager.use(
        "m1",
        () => convo.route({ messages, tools }, cfg.requestTimeoutMs, ka),
        priority,
      );
    },
    async runDocumentPipeline(input, priority = "P2") {
      // §16/§17: take an exclusive lease on the heavy workers; if host RAM is
      // critical, refuse so the SaaS core is protected (defer the job).
      const admission = resource.admit("m3", priority);
      if (!admission.ok) {
        throw new Error(`AI deferred: ${admission.reason}`);
      }
      const leaseM2 = resource.acquire("m2", "doc-pipeline", priority);
      const usedOcr = !hasUsableTextLayer(input.textLayer);
      let ocrOut: Awaited<ReturnType<typeof runOcr>> | null = null;
      try {
        ocrOut = usedOcr
          ? await manager.use("m2", () => runOcr(cfg, { pdf: input.pdf, timeoutMs: cfg.requestTimeoutMs }), priority)
          : null;
      } finally {
        // Release the M2 lease even on OCR failure / cancellation so it is
        // never held by an abandoned job.
        resource.release("m2", leaseM2.holder);
      }
      const text = input.textLayer ?? (ocrOut as { text?: string } | null)?.text ?? "";
      logger.info({ usedOcr, textLen: text.length, priority }, "doc pipeline");
      const leaseM3 = resource.acquire("m3", "doc-pipeline", priority);
      let doc: DocumentExtraction;
      // Under the active M3 lease pin the model for a finite window so
      // multi-page / multi-retry jobs do not re-cold-start; released below.
      const ka = leaseKeepAliveSec("m3");
      try {
        doc = await manager.use("m3", () =>
          docIntel.extract(
            { text, metadata: input.metadata, schemaFields: input.schemaFields ?? [] },
            cfg.requestTimeoutMs,
            ka,
          ),
        );
      } finally {
        // Release the M3 lease and evict the model on completion AND on
        // failure / cancellation, so no abandoned job leaves it resident.
        resource.release("m3", leaseM3.holder);
        // Release M3 after the pipeline completes so it isn't resident on a
        // document-heavy service that mostly runs M1.
        await manager.stopWorker("m3").catch(() => {});
      }
      return { ocr: ocrOut, doc, usedOcr };
    },
    health: () => manager.health(),
    aiStatus: () => resource.status(),
    stopAll: () => manager.stopAll(),
  };
}

export { parseToolAction };
export type { ToolAction, DocumentExtraction };
