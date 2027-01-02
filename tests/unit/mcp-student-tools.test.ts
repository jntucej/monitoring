import { describe, it, expect } from "vitest";
import "@/lib/mcp/register-external-tools";
import {
  classifyToolCapability,
  getExternalReadOnlyTools,
  isDeniedExternalToolName,
} from "@/lib/mcp/external-read-only-registry";

const TOOL_NAMES = [
  "academic.get_my_syllabus",
  "academic.get_my_attendance_by_class",
] as const;

describe("Student MCP tool exposure", () => {
  const tools = getExternalReadOnlyTools();
  const byName = new Map(tools.map((tool) => [tool.name, tool]));

  it.each(TOOL_NAMES)("%s is registered as a read-only tool", (name) => {
    const tool = byName.get(name);
    expect(tool).toBeDefined();
    expect(tool?.risk).toBe("read");
    expect(tool?.handler).toBeTypeOf("function");
    expect(isDeniedExternalToolName(name)).toBe(false);
    expect(classifyToolCapability(name)).toBe("read");
  });

  it("exposes only strict read-only schemas to MCP clients", () => {
    for (const name of TOOL_NAMES) {
      const tool = byName.get(name);
      expect(tool?.inputSchema).toBeDefined();
      expect(() => tool!.inputSchema.parse({})).not.toThrow();
      expect(() => tool!.inputSchema.parse({ notARealParam: true })).toThrow();
    }
  });
});
