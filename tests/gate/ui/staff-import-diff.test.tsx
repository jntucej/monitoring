// tests/gate/ui/staff-import-diff.test.tsx
//
// jsdom render tests for StaffImportDiff — asserts ACTUAL rendered output:
// before/after values come from the comparison entries, unchanged/new/error
// states render distinctly, null/empty/long values are handled, and the
// advisory-only boundary is surfaced. No fabricated values.

import React from "react";
import { render, screen } from "@testing-library/react";
import { StaffImportDiff, type StaffFieldComparison } from "@/components/admin/StaffImportDiff";

describe("StaffImportDiff", () => {
  it("renders nothing for a new employee (no existing match)", () => {
    const { container } = render(
      <StaffImportDiff comparison={[]} existingMatch={false} status="VALID" />,
    );
    expect(screen.queryByTestId("staff-import-diff")).toBeNull();
    expect(container.innerHTML).toBe("");
  });

  it("renders an 'unchanged' state for an existing match with no diffs", () => {
    render(<StaffImportDiff comparison={[]} existingMatch={true} status="WARNING" />);
    expect(screen.getByTestId("staff-import-diff")).toBeInTheDocument();
    expect(screen.getByText(/unchanged/i)).toBeInTheDocument();
    expect(screen.queryByTestId("staff-import-diff-table")).toBeNull();
  });

  it("renders genuine before/after values from the comparison entries", () => {
    const comparison: StaffFieldComparison[] = [
      { field: "email", from: "old@example.com", to: "new@example.com" },
    ];
    render(<StaffImportDiff comparison={comparison} existingMatch={true} status="WARNING" />);
    expect(screen.getByTestId("staff-import-diff-from")).toHaveTextContent("old@example.com");
    expect(screen.getByTestId("staff-import-diff-to")).toHaveTextContent("new@example.com");
    // The count badge text is split across JSX containers; match on content.
    expect(screen.getByTestId("staff-import-diff").textContent).toMatch(/1 field differs/i);
  });

  it("renders multiple field diffs", () => {
    const comparison: StaffFieldComparison[] = [
      { field: "name", from: "Old Name", to: "New Name" },
      { field: "email", from: "a@x.com", to: "b@x.com" },
      { field: "role", from: "staff", to: "faculty" },
    ];
    render(<StaffImportDiff comparison={comparison} existingMatch={true} status="WARNING" />);
    const rows = screen.getAllByTestId("staff-import-diff-row");
    expect(rows).toHaveLength(3);
    expect(screen.getByTestId("staff-import-diff").textContent).toMatch(/3 fields differ/i);
  });

  it("shows the conflict badge and 'commit blocked' when status is ERROR", () => {
    const comparison: StaffFieldComparison[] = [
      { field: "name", from: "Existing", to: "Different" },
    ];
    render(<StaffImportDiff comparison={comparison} existingMatch={true} status="ERROR" />);
    expect(screen.getByText(/conflict — commit blocked/i)).toBeInTheDocument();
    // The diff still renders (so the admin sees WHAT conflicts), but the
    // conflict badge makes clear it is not an update path.
    expect(screen.getByTestId("staff-import-diff-from")).toHaveTextContent("Existing");
  });

  it("distinguishes empty-string values from missing (null) values", () => {
    const comparison: StaffFieldComparison[] = [
      { field: "name", from: "", to: "Real Name" },
      { field: "role", from: null as unknown as string, to: "faculty" },
    ];
    render(<StaffImportDiff comparison={comparison} existingMatch={true} status="WARNING" />);
    const froms = screen.getAllByTestId("staff-import-diff-from");
    expect(froms[0]).toHaveTextContent("(empty)");
    expect(froms[1]).toHaveTextContent("—");
  });

  it("handles long values without crashing (truncation is CSS, content intact)", () => {
    const long = "x".repeat(500);
    const comparison: StaffFieldComparison[] = [{ field: "email", from: long, to: "short@x.com" }];
    render(<StaffImportDiff comparison={comparison} existingMatch={true} status="WARNING" />);
    expect(screen.getByTestId("staff-import-diff-from")).toHaveTextContent(long);
  });

  it("surfaces the advisory-only boundary (never edits existing record)", () => {
    const comparison: StaffFieldComparison[] = [{ field: "email", from: "a@x.com", to: "b@x.com" }];
    render(<StaffImportDiff comparison={comparison} existingMatch={true} status="WARNING" />);
    expect(screen.getByText(/never edits an existing employee/i)).toBeInTheDocument();
  });
});
