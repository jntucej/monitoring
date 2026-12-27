import { describe, it, expect } from "vitest";
import {
  routeTools,
  classifyDomain,
  rankCandidates,
  type ToolCandidate,
} from "@/lib/agent/tool-router";
import type { ToolSpec } from "../../../model-runtime/schemas/m1";

// Build a candidate set mirroring the approved capability shape.
function cand(over: Partial<ToolCandidate>): ToolCandidate {
  return {
    name: over.name ?? "get_x",
    domain: over.domain ?? "academic",
    description: over.description ?? "x",
    keywords: over.keywords ?? [],
    requiredCapabilities: over.requiredCapabilities ?? ["agent.read"],
    risk: over.risk ?? "read",
    enabled: over.enabled ?? true,
  };
}

const ATTENDANCE_TOOLS: ToolCandidate[] = [
  cand({ name: "get_faculty_attendance", domain: "attendance", description: "Get faculty attendance", keywords: ["attendance", "present", "absent"] }),
  cand({ name: "get_student_attendance", domain: "attendance", description: "Get student attendance", keywords: ["attendance", "present"] }),
  cand({ name: "get_faculty_timetable", domain: "timetable", description: "Get faculty timetable", keywords: ["timetable", "schedule", "class"] }),
  cand({ name: "get_faculty_roster", domain: "students", description: "Get class roster", keywords: ["roster", "students", "class"] }),
];

describe("classifyDomain", () => {
  it("detects attendance intent", () => {
    expect(classifyDomain("show attendance for my class")).toBe("attendance");
  });
  it("detects timetable intent", () => {
    expect(classifyDomain("what is my timetable today")).toBe("timetable");
  });
  it("returns null when no domain matches", () => {
    expect(classifyDomain("hello there")).toBeNull();
  });
});

describe("rankCandidates", () => {
  it("ranks keyword matches above non-matches", () => {
    const ranked = rankCandidates("attendance present absent", ATTENDANCE_TOOLS);
    expect(ranked[0].name).toBe("get_faculty_attendance");
  });

  it("filters out disabled candidates", () => {
    const withDisabled = [
      ...ATTENDANCE_TOOLS,
      cand({ name: "legacy_tool", domain: "attendance", keywords: ["attendance"], enabled: false }),
    ];
    const ranked = rankCandidates("attendance", withDisabled);
    expect(ranked.map((r) => r.name)).not.toContain("legacy_tool");
  });

  it("returns empty for a query with no matches", () => {
    expect(rankCandidates("quantum physics", ATTENDANCE_TOOLS)).toEqual([]);
  });

  it("is deterministic (same input, same order)", () => {
    const a = rankCandidates("attendance class", ATTENDANCE_TOOLS);
    const b = rankCandidates("attendance class", ATTENDANCE_TOOLS);
    expect(a.map((r) => r.name)).toEqual(b.map((r) => r.name));
  });
});

describe("routeTools", () => {
  it("exposes at most MAX_TOOLS per request", () => {
    const many: ToolCandidate[] = Array.from({ length: 30 }, (_, i) =>
      cand({ name: `get_tool_${i}`, domain: "attendance", keywords: ["attendance"] }),
    );
    const routed = routeTools({ query: "attendance", candidates: many, maxTools: 8 });
    expect(routed.length).toBeLessThanOrEqual(8);
  });

  it("exposes at least the top relevant tool when matches exist", () => {
    const routed = routeTools({ query: "attendance present", candidates: ATTENDANCE_TOOLS, maxTools: 8 });
    expect(routed.length).toBeGreaterThan(0);
    expect(routed[0].name).toBe("get_faculty_attendance");
  });

  it("emits ToolSpec shape compatible with the M1 ConversationWorker", () => {
    const routed = routeTools({ query: "attendance", candidates: ATTENDANCE_TOOLS, maxTools: 3 });
    for (const spec of routed) {
      expect(typeof spec.name).toBe("string");
      expect(typeof spec.description).toBe("string");
      expect(typeof spec.parameters).toBe("object");
    }
  });

  it("returns empty when no candidate matches (model then replies conversationally)", () => {
    const routed = routeTools({ query: "unrelated gibberish", candidates: ATTENDANCE_TOOLS, maxTools: 8 });
    expect(routed).toEqual([]);
  });

  it("never exposes a disabled candidate even on a strong keyword hit", () => {
    const withDisabled = [
      cand({ name: "get_faculty_attendance", domain: "attendance", keywords: ["attendance"], enabled: true }),
      cand({ name: "get_attendance_admin_override", domain: "attendance", keywords: ["attendance"], enabled: false }),
    ];
    const routed = routeTools({ query: "attendance", candidates: withDisabled, maxTools: 8 });
    expect(routed.map((r) => r.name)).not.toContain("get_attendance_admin_override");
  });

  it("respects an explicit maxTools cap of 3", () => {
    const routed = routeTools({ query: "attendance class students", candidates: ATTENDANCE_TOOLS, maxTools: 3 });
    expect(routed.length).toBeLessThanOrEqual(3);
  });
});