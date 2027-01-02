import { describe, it, expect, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createExternalMcpServer } from "@/lib/mcp/server-factory";
import type { AuthContext } from "@/lib/authContext";

const auth = {
  authUserId: "00000000-0000-0000-0000-000000000001",
  userId: "00000000-0000-0000-0000-000000000001",
  role: "student",
  roles: ["student"],
  status: "ACTIVE",
  email: "student@example.edu",
  isAuthenticated: true,
  isActive: true,
} as unknown as AuthContext;

describe("External MCP server wiring", () => {
  it("exposes the student syllabus and attendance-by-class tools with schemas", async () => {
    const server = createExternalMcpServer(auth, {
      clientId: "test-client",
      clientScopes: ["academic:read"],
      clientStatus: "active",
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);
    const client = new Client({ name: "mcp-wiring-test", version: "1.0.0" });
    await client.connect(clientTransport);

    try {
      const listed = await client.listTools();
      for (const toolName of [
        "student.get_my_academic_calendar",
        "student.get_my_announcements",
        "student.get_my_upcoming_classes",
      ]) {
        expect(listed.tools.some((tool) => tool.name === toolName)).toBe(true);
      }
      const syllabus = listed.tools.find(
        (tool) => tool.name === "academic.get_my_syllabus",
      );
      const attendance = listed.tools.find(
        (tool) => tool.name === "academic.get_my_attendance_by_class",
      );

      expect(syllabus).toBeDefined();
      expect(attendance).toBeDefined();
      expect(syllabus?.inputSchema).toMatchObject({ type: "object" });
      expect(attendance?.inputSchema).toMatchObject({ type: "object" });
      // The registry's strict schema should be forwarded to the client, not
      // replaced by an empty passthrough object.
      expect(JSON.stringify(syllabus?.inputSchema)).not.toContain(
        '"additionalProperties":true',
      );
    } finally {
      await client.close();
      await server.close();
    }
  });
});
