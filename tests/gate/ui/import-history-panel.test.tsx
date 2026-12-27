// tests/gate/ui/import-history-panel.test.tsx
//
// jsdom render tests for ImportHistoryPanel (#4) — asserts ACTUAL rendered
// output: empty state, error state, populated rows with safe metadata only,
// workflow labels, and the absence of any action controls (read-only guarantee).

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

// Mock the data fetch + auth headers so the panel renders deterministically.
const mockFetch = jest.fn();
global.fetch = mockFetch as never;
jest.mock("@/lib/utils", () => ({
  getAuthHeaders: () => ({}),
  cn: (...a: unknown[]) => a.filter(Boolean).join(" "),
}));
// Skeleton pulls in @heroui/react (ESM) which the gate jest transform doesn't
// handle; it's a trivial loading placeholder, not the behavior under test.
jest.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => <div className={className} data-testid="skeleton" />,
}));

import { ImportHistoryPanel } from "@/components/admin/ImportHistoryPanel";

function batch(overrides: Record<string, unknown> = {}) {
  return {
    id: "b1",
    batch_code: "STAFF-1700000000000",
    workflow: "staff",
    uploaded_by: "u1",
    source_filename: "staff.csv",
    total_rows: 10,
    valid_rows: 8,
    warning_rows: 1,
    error_rows: 1,
    status: "COMMITTED",
    created_at: "2026-12-01T10:00:00Z",
    committed_at: "2026-12-01T10:05:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockFetch.mockReset();
});

describe("ImportHistoryPanel", () => {
  it("renders an empty state when there are no batches", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { batches: [], limit: 20, offset: 0 } }),
    });
    render(<ImportHistoryPanel />);
    await waitFor(() => expect(screen.getByTestId("import-history-empty")).toBeInTheDocument());
    expect(screen.getByText(/No imports yet/i)).toBeInTheDocument();
  });

  it("renders an error state when the API fails", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ success: false, error: "Unable to load import history" }),
    });
    render(<ImportHistoryPanel />);
    await waitFor(() => expect(screen.getByTestId("import-history-error")).toBeInTheDocument());
    expect(screen.getByTestId("import-history-error")).toHaveTextContent(/Unable to load import history/i);
  });

  it("renders populated rows with safe metadata + workflow labels", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { batches: [batch(), batch({ id: "b2", batch_code: "STU-2", workflow: "student", status: "STAGED", committed_at: null })], limit: 20, offset: 0 },
      }),
    });
    render(<ImportHistoryPanel />);
    await waitFor(() => expect(screen.getAllByTestId("import-history-row")).toHaveLength(2));
    expect(screen.getByText("STAFF-1700000000000")).toBeInTheDocument();
    expect(screen.getByText("STU-2")).toBeInTheDocument();
    // Workflow labels rendered in the table rows (scope to the table so the
    // "Staff"/"Student" filter buttons don't collide with the row labels).
    const table = screen.getByTestId("import-history-table");
    expect(table).toHaveTextContent("Staff");
    expect(table).toHaveTextContent("Student");
    // Status labels (scope to the table body so column headers like "Committed"
    // don't collide with the status badges).
    const body = table.querySelector("tbody");
    expect(body?.textContent).toContain("Committed");
    expect(body?.textContent).toContain("Staged");
    // STAGED batch has null committed_at → renders "—" safely.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("does NOT render any action controls (read-only guarantee)", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { batches: [batch()], limit: 20, offset: 0 } }),
    });
    render(<ImportHistoryPanel />);
    await waitFor(() => expect(screen.getByTestId("import-history-row")).toBeInTheDocument());
    const text = screen.getByTestId("import-history-panel").textContent ?? "";
    // No retry / rollback / delete / reprocess / edit affordances.
    expect(text).not.toMatch(/retry|rollback|delete|reprocess|re-import|edit/i);
  });

  it("does not render raw payload / PII columns", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { batches: [batch()], limit: 20, offset: 0 } }),
    });
    render(<ImportHistoryPanel />);
    await waitFor(() => expect(screen.getByTestId("import-history-row")).toBeInTheDocument());
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent?.toLowerCase() ?? "");
    expect(headers.some((h) => h.includes("raw"))).toBe(false);
    expect(headers.some((h) => h.includes("payload"))).toBe(false);
  });
});
