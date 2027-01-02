import { randomUUID } from "crypto";
import { validateCanonicalEvent, redactSecrets, type CanonicalSecurityEvent } from "./canonical";

export type IngestionOutcome = "ACCEPTED" | "DUPLICATE" | "REJECTED" | "RETRYABLE_FAILURE" | "PERMANENT_FAILURE";

export interface IngestionResult {
  event_id: string;
  outcome: IngestionOutcome;
  reason?: string;
}

export interface StorageAdapter {
  persist(event: CanonicalSecurityEvent): Promise<void>;
  exists(source: string, sourceEventId: string): Promise<boolean>;
}

export class InMemoryStorage implements StorageAdapter {
  private store = new Map<string, CanonicalSecurityEvent>();
  private keyOf(source: string, id: string) { return `${source}::${id}`; }
  async persist(event: CanonicalSecurityEvent) { this.store.set(this.keyOf(event.source, event.source_event_id), event); }
  async exists(source: string, id: string) { return this.store.has(this.keyOf(source, id)); }
  size() { return this.store.size; }
  all() { return [...this.store.values()]; }
  clear() { this.store.clear(); }
}

export interface IngestionMetrics {
  accepted: number; duplicate: number; rejected: number; retryable: number; permanent: number;
}

export class IngestionService {
  private metrics: IngestionMetrics = { accepted: 0, duplicate: 0, rejected: 0, retryable: 0, permanent: 0 };
  constructor(private storage: StorageAdapter, private maxBatch = 100) {}

  async ingestOne(raw: unknown, sourceIdentity: string): Promise<IngestionResult> {
    if (!sourceIdentity || typeof sourceIdentity !== "string") {
      this.metrics.rejected++;
      return { event_id: "", outcome: "REJECTED", reason: "missing source identity" };
    }
    const v = validateCanonicalEvent(raw);
    if (!v.ok) {
      this.metrics.rejected++;
      return { event_id: (raw as any)?.event_id ?? "", outcome: "REJECTED", reason: v.error };
    }
    const event = v.value;
    // redact secrets in raw_payload before persist
    event.raw_payload = redactSecrets(event.raw_payload) as Record<string, unknown>;
    if (await this.storage.exists(event.source, event.source_event_id)) {
      this.metrics.duplicate++;
      return { event_id: event.event_id, outcome: "DUPLICATE", reason: "source+source_event_id already present" };
    }
    try {
      await this.storage.persist(event);
      this.metrics.accepted++;
      return { event_id: event.event_id, outcome: "ACCEPTED" };
    } catch (e) {
      this.metrics.retryable++;
      return { event_id: event.event_id, outcome: "RETRYABLE_FAILURE", reason: String(e) };
    }
  }

  async ingestBatch(raws: unknown[], sourceIdentity: string): Promise<IngestionResult[]> {
    if (!Array.isArray(raws)) return [{ event_id: "", outcome: "REJECTED", reason: "batch must be array" }];
    if (raws.length > this.maxBatch) return raws.slice(0, this.maxBatch).map(() => ({ event_id: "", outcome: "REJECTED", reason: "batch exceeds max size" }));
    const out: IngestionResult[] = [];
    for (const r of raws) out.push(await this.ingestOne(r, sourceIdentity));
    return out;
  }

  getMetrics() { return { ...this.metrics }; }
}