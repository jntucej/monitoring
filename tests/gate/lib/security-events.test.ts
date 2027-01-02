import { validateCanonicalEvent, redactSecrets } from "@/lib/intelligence/security-events/canonical";
import { IngestionService, InMemoryStorage } from "@/lib/intelligence/security-events/ingestion";
import { correlateEvents, dedupeIncidents } from "@/lib/intelligence/security-events/correlation";
import { canTransition, transition } from "@/lib/intelligence/security-events/incident-lifecycle";
import { normalizeCoraza } from "@/lib/intelligence/security-events/adapters/coraza";
import { normalizeSuricata } from "@/lib/intelligence/security-events/adapters/suricata";

function makeEvent(overrides: Record<string, unknown> = {}) {
  return {
    event_id: "123e4567-e89b-12d3-a456-426614174000",
    schema_version: "1.0.0",
    source: "cejoss",
    source_event_id: "src-1",
    source_instance_id: "inst-1",
    host_id: "host-1",
    occurred_at: new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: "medium",
    category: "authentication",
    event_type: "login",
    title: "login attempt",
    description: "",
    actor: { user: null, ip: "1.2.3.4", process: null },
    target: { host: "host-1", service: "api", resource: null },
    raw_payload: {},
    tags: [],
    correlation_id: null,
    incident_id: null,
    ...overrides,
  };
}

describe("canonical event validation", () => {
  it("accepts valid event", () => {
    const r = validateCanonicalEvent(makeEvent()) as any;
    expect(r.ok).toBe(true);
  });
  it("rejects missing required field", () => {
    const e = makeEvent() as Record<string, unknown>;
    delete e.event_id;
    const r = validateCanonicalEvent(e);
    expect(r.ok).toBe(false);
  });
  it("rejects bad schema_version", () => {
    const r = validateCanonicalEvent(makeEvent({ schema_version: "1" }));
    expect(r.ok).toBe(false);
  });
  it("redacts secrets", () => {
    const out = redactSecrets({ password: "x", nested: { token: "y", ok: 1 } }) as Record<string, unknown>;
    expect(out.password).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).token).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).ok).toBe(1);
  });
});

describe("ingestion service", () => {
  it("accepts valid event", async () => {
    const s = new InMemoryStorage();
    const svc = new IngestionService(s);
    const r = await svc.ingestOne(makeEvent(), "src-identity");
    expect(r.outcome).toBe("ACCEPTED");
    expect(s.size()).toBe(1);
  });
  it("rejects invalid event", async () => {
    const s = new InMemoryStorage();
    const svc = new IngestionService(s);
    const r = await svc.ingestOne({ foo: 1 }, "src-identity");
    expect(r.outcome).toBe("REJECTED");
  });
  it("detects duplicate", async () => {
    const s = new InMemoryStorage();
    const svc = new IngestionService(s);
    await svc.ingestOne(makeEvent(), "src-identity");
    const r = await svc.ingestOne(makeEvent(), "src-identity");
    expect(r.outcome).toBe("DUPLICATE");
  });
  it("rejects missing source identity", async () => {
    const s = new InMemoryStorage();
    const svc = new IngestionService(s);
    const r = await svc.ingestOne(makeEvent(), "");
    expect(r.outcome).toBe("REJECTED");
  });
  it("batch ingestion", async () => {
    const s = new InMemoryStorage();
    const svc = new IngestionService(s);
    const res = await svc.ingestBatch([makeEvent(), makeEvent({ source_event_id: "src-2" })], "src-identity");
    expect(res).toHaveLength(2);
    expect(res[0].outcome).toBe("ACCEPTED");
    expect(res[1].outcome).toBe("ACCEPTED");
  });
  it("partial batch failure", async () => {
    const s = new InMemoryStorage();
    const svc = new IngestionService(s);
    const res = await svc.ingestBatch([makeEvent(), { foo: 1 }], "src-identity");
    expect(res[0].outcome).toBe("ACCEPTED");
    expect(res[1].outcome).toBe("REJECTED");
  });
});

describe("correlation engine", () => {
  it("groups events within window", () => {
    const now = new Date().toISOString();
    const evs = [
      { event_id: "e1", source: "x", source_event_id: "s1", severity: "high", category: "authentication", host_id: "h1", actor: { ip: "1.1.1.1", user: null }, target: { service: "api" }, occurred_at: now },
      { event_id: "e2", source: "x", source_event_id: "s2", severity: "high", category: "authentication", host_id: "h1", actor: { ip: "1.1.1.1", user: null }, target: { service: "api" }, occurred_at: now },
    ] as any;
    const c = correlateEvents(evs);
    expect(c).toHaveLength(1);
    expect(c[0].events).toHaveLength(2);
  });
  it("dedupes incidents", () => {
    const now = new Date().toISOString();
    const evs = [
      { event_id: "e1", source: "x", source_event_id: "s1", severity: "high", category: "authentication", host_id: "h1", actor: { ip: "1.1.1.1", user: null }, target: { service: "api" }, occurred_at: now },
      { event_id: "e2", source: "x", source_event_id: "s2", severity: "high", category: "authentication", host_id: "h1", actor: { ip: "1.1.1.1", user: null }, target: { service: "api" }, occurred_at: now },
    ] as any;
    const c = dedupeIncidents(correlateEvents(evs));
    expect(c).toHaveLength(1);
  });
});

describe("incident lifecycle", () => {
  it("allows valid transition", () => {
    expect(canTransition("NEW", "TRIAGED")).toBe(true);
  });
  it("rejects invalid transition", () => {
    expect(canTransition("NEW", "RESOLVED")).toBe(false);
  });
  it("transition returns audit", () => {
    const r = transition("NEW", "TRIAGED", "user-1");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.audit.actor).toBe("user-1");
  });
});

describe("coraza adapter", () => {
  it("normalizes and redacts headers", () => {
    const ev = normalizeCoraza({
      transaction_id: "t1",
      rule_id: 942100,
      severity: "critical",
      message: "SQLi",
      request: { method: "POST", uri: "/login", ip: "2.2.2.2", host: "example.com", headers: { Cookie: "secret", "X-Foo": "bar" } },
    });
    expect(ev).not.toBeNull();
    expect((ev!.raw_payload as any).request.headers.Cookie).toBe("[REDACTED]");
    expect((ev!.raw_payload as any).request.headers["X-Foo"]).toBe("bar");
  });
  it("returns null without transaction_id", () => {
    expect(normalizeCoraza({})).toBeNull();
  });
});

describe("suricata adapter", () => {
  it("normalizes alert", () => {
    const ev = normalizeSuricata({ event_type: "alert", timestamp: new Date().toISOString(), src_ip: "3.3.3.3", dest_ip: "4.4.4.4", alert: { signature: "ET SCAN", severity: 1, signature_id: 1 } });
    expect(ev).not.toBeNull();
    expect(ev!.severity).toBe("critical");
  });
  it("returns null without event_type", () => {
    expect(normalizeSuricata({})).toBeNull();
  });
});
import { normalizeCaddyAccess } from "@/lib/intelligence/security-events/adapters/caddy";
import { normalizeCejosAuth } from "@/lib/intelligence/security-events/adapters/cejoss-auth";
import { normalizePostgresAudit } from "@/lib/intelligence/security-events/adapters/postgres-audit";
import { normalizeSsh } from "@/lib/intelligence/security-events/adapters/linux-ssh";
import { normalizeDockerLifecycle } from "@/lib/intelligence/security-events/adapters/docker-lifecycle";

describe("source adapters (phase 3)", () => {
  it("normalizes caddy access with status mapping", () => {
    const ev = normalizeCaddyAccess({ ts: "2026-12-01T00:00:00Z", request: { method: "GET", uri: "/admin", remote_ip: "9.9.9.9", host: "h" }, status: 403 });
    expect(ev).not.toBeNull();
    expect(ev!.actor.ip).toBe("9.9.9.9");
    expect(ev!.severity).toBe("medium");
  });
  it("rejects caddy malformed", () => {
    expect(normalizeCaddyAccess(null)).toBeNull();
  });
  it("normalizes cejos auth", () => {
    const ev = normalizeCejosAuth({ event_type: "login", outcome: "failure", user_id: "u1", ip: "8.8.8.8" });
    expect(ev).not.toBeNull();
    expect(ev!.category).toBe("authentication");
  });
  it("rejects cejos missing event_type", () => {
    expect(normalizeCejosAuth({})).toBeNull();
  });
  it("normalizes postgres audit", () => {
    const ev = normalizePostgresAudit({ action: "login", status: "failure", user: "u1" });
    expect(ev).not.toBeNull();
    expect(ev!.severity).toBe("high");
  });
  it("rejects postgres missing action", () => {
    expect(normalizePostgresAudit({})).toBeNull();
  });
  it("normalizes ssh event", () => {
    const ev = normalizeSsh({ event: "failed", user: "root" });
    expect(ev).not.toBeNull();
    expect(ev!.severity).toBe("high");
  });
  it("rejects ssh missing event", () => {
    expect(normalizeSsh({})).toBeNull();
  });
  it("normalizes docker lifecycle", () => {
    const ev = normalizeDockerLifecycle({ Action: "die", Actor: { ID: "abc" }, Type: "container", time: 0 });
    expect(ev).not.toBeNull();
    expect(ev!.category).toBe("container");
  });
  it("rejects docker missing action", () => {
    expect(normalizeDockerLifecycle({})).toBeNull();
  });
});
