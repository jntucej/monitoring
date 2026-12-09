// tests/gate/ui/people-presence-panel.test.tsx
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";

// Mutable role so a single render helper can exercise principal vs admin links.
let currentRole: string = "principal";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: unknown; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : ""} {...rest}>
      {children}
    </a>
  ),
}));

jest.mock("@/stores/authStore", () => ({
  useAuthStore: (selector: (s: { user: { role: string } }) => unknown) =>
    selector({ user: { role: currentRole } }),
}));

const presencePayload = {
  byBranch: [
    { key: "CSE", label: "CSE", inside: 24, outside: 6, unknown: 1, total: 31 },
    { key: "IT", label: "IT", inside: 19, outside: 8, unknown: 2, total: 29 },
    { key: "ECE", label: "ECE", inside: 22, outside: 5, unknown: 0, total: 27 },
    { key: "EEE", label: "EEE", inside: 16, outside: 9, unknown: 3, total: 28 },
  ],
  byHostelBlock: [
    { key: "BOYS-2", label: "BOYS-2", inside: 28, outside: 7, unknown: 0, total: 35 },
    { key: "GIRLS-1", label: "GIRLS-1", inside: 24, outside: 5, unknown: 1, total: 30 },
    { key: "day_scholar", label: "Day scholar", inside: 29, outside: 16, unknown: 5, total: 50 },
  ],
  totals: { inside: 81, outside: 28, unknown: 6, total: 115 },
  people: [
    { id: "uuid-std-1", name: "Aarav Mehta", unique_id: "2711201", role: "student", branch_key: "CSE", branch_label: "CSE", hostel_block: "BOYS-2", campus_state: "IN", in_class_today: true, is_hostel_student: true },
    { id: "uuid-std-2", name: "Priya Sharma", unique_id: "2711203", role: "student", branch_key: "CSE", branch_label: "CSE", hostel_block: "GIRLS-1", campus_state: "IN", in_class_today: false, is_hostel_student: true },
    { id: "uuid-std-3", name: "Rohan Iyer", unique_id: "2711202", role: "student", branch_key: "IT", branch_label: "IT", hostel_block: "BOYS-2", campus_state: "IN", in_class_today: true, is_hostel_student: true },
    { id: "uuid-std-4", name: "Meera Pillai", unique_id: "2711204", role: "student", branch_key: "ECE", branch_label: "ECE", hostel_block: null, campus_state: "OUT", in_class_today: false, is_hostel_student: false },
    { id: "uuid-std-5", name: "Kabir Singh", unique_id: "2711211", role: "student", branch_key: "EEE", branch_label: "EEE", hostel_block: "BOYS-2", campus_state: "OUT", in_class_today: false, is_hostel_student: true },
    { id: "uuid-std-6", name: "Ananya Rao", unique_id: "2711212", role: "student", branch_key: "CSE", branch_label: "CSE", hostel_block: "GIRLS-1", campus_state: "IN", in_class_today: true, is_hostel_student: true },
    { id: "uuid-f-1", name: "Dr. N. Reddy", unique_id: "FAC-104", role: "faculty", branch_key: "CSE", branch_label: "CSE", hostel_block: null, campus_state: "IN", in_class_today: true, is_hostel_student: false },
    { id: "uuid-s-1", name: "Ravi Kumar", unique_id: "STF-220", role: "staff", branch_key: "IT", branch_label: "IT", hostel_block: null, campus_state: "OUT", in_class_today: false, is_hostel_student: false },
  ],
  atRisk: {
    in_hostel_not_in_class: [
      { id: "uuid-std-2", name: "Priya Sharma", unique_id: "2711203", branch: "CSE", hostel_block: "GIRLS-1" },
    ],
    out_no_checkin: [
      { id: "uuid-std-5", name: "Kabir Singh", unique_id: "2711211", branch: "EEE", hostel_block: "BOYS-2" },
    ],
    counts: { in_hostel_not_in_class: 1, out_no_checkin: 1 },
  },
  generated_at: "2026-12-09T09:00:00.000Z",
};

jest.mock("@/hooks/useApiResource", () => ({
  useApiResource: () => ({
    data: { success: true, data: presencePayload },
    loading: false,
    error: null,
    refresh: jest.fn(),
  }),
}));

import { PeoplePresencePanel } from "@/components/shared/PeoplePresencePanel";

describe("<PeoplePresencePanel>", () => {
  beforeEach(() => {
    currentRole = "principal";
  });

  it("pins the at-risk flags first and shows the totals", () => {
    render(<PeoplePresencePanel />);
    expect(screen.getByText(/In hostel, not in class today/i)).toBeInTheDocument();
    expect(screen.getByText(/No check-in today/i)).toBeInTheDocument();
    // pinned cohorts name the person
    expect(screen.getAllByText("Priya Sharma").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kabir Singh").length).toBeGreaterThan(0);
    // grand totals
    expect(screen.getByText("81")).toBeInTheDocument();
    expect(screen.getByText("28")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    // full roster
    expect(screen.getByText("8 people")).toBeInTheDocument();
  });

  it("filters the roster by branch via the branch infographic", () => {
    render(<PeoplePresencePanel />);
    // CSE has 4 people in the mock roster (3 students + 1 faculty).
    const byBranch = screen.getByText(/By branch/i).closest("div")!.parentElement!;
    const cseBtn = within(byBranch).getAllByRole("button").find((b) => /CSE/.test(b.textContent ?? ""))!;
    fireEvent.click(cseBtn);
    expect(screen.getByText("4 people")).toBeInTheDocument();
  });

  it("filters the roster by hostel block (previously a no-op)", () => {
    render(<PeoplePresencePanel />);
    const boys = screen.getByRole("button", { name: /BOYS-2/ });
    fireEvent.click(boys);
    // BOYS-2 residents: std-1, std-3, std-5
    expect(screen.getByText("3 people")).toBeInTheDocument();
    expect(screen.getByText(/Block: BOYS-2/)).toBeInTheDocument();
  });

  it("links principal students by UUID to the principal record route", () => {
    render(<PeoplePresencePanel />);
    const roster = screen.getByText(/^People/).closest("div")!.parentElement!;
    const link = within(roster).getAllByRole("link").find((a) => a.textContent?.includes("Aarav Mehta"))!;
    expect(link).toHaveAttribute("href", "/principal/students/uuid-std-1");
  });

  it("links admin students by unique_id to the admin record route", () => {
    currentRole = "admin";
    render(<PeoplePresencePanel />);
    const roster = screen.getByText(/^People/).closest("div")!.parentElement!;
    const link = within(roster).getAllByRole("link").find((a) => a.textContent?.includes("Aarav Mehta"))!;
    expect(link).toHaveAttribute("href", "/admin/students/2711201");
  });
});
