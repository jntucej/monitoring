import { describe, expect, it } from "vitest";
import { computeSubjectSummary } from "@/lib/student/academic-status";

const material = (id: string, unitId: string | null, createdAt: string) => ({
  id,
  title: `Material ${id}`,
  kind: "PDF",
  createdAt,
  facultyName: "Dr. Test",
  unitId,
});

describe("computeSubjectSummary", () => {
  it("completes units that have linked materials", () => {
    const summary = computeSubjectSummary({
      classId: "class-1",
      className: "CSE A",
      subjectCode: "CS101",
      subjectName: "Programming",
      units: [
        { id: "u1", unitNo: 1, title: "Basics" },
        { id: "u2", unitNo: 2, title: "Control" },
      ],
      materials: [material("m1", "u1", "2027-01-01T00:00:00.000Z")],
    });

    expect(summary.totalUnits).toBe(2);
    expect(summary.completedUnits).toBe(1);
    expect(summary.completionPct).toBe(50);
    expect(summary.units[0].completed).toBe(true);
    expect(summary.units[1].completed).toBe(false);
    expect(summary.nextTopic).toBe("Control");
    expect(summary.units[0].resources).toHaveLength(1);
    expect(summary.units[0].resources[0].title).toBe("Material m1");
    expect(summary.units[1].resources).toHaveLength(0);
  });

  it("returns null completion when no syllabus units are published", () => {
    const summary = computeSubjectSummary({
      classId: "class-1",
      className: "CSE A",
      subjectCode: "CS101",
      subjectName: "Programming",
      units: [],
      materials: [material("m1", null, "2027-01-01T00:00:00.000Z")],
    });

    expect(summary.completionPct).toBeNull();
    expect(summary.materialsCount).toBe(1);
    expect(summary.materialsUnassigned).toBe(1);
    expect(summary.nextTopic).toBe("Material m1");
  });

  it("does not let unassigned materials complete a unit", () => {
    const summary = computeSubjectSummary({
      classId: "class-1",
      className: "CSE A",
      subjectCode: "CS101",
      subjectName: "Programming",
      units: [{ id: "u1", unitNo: 1, title: "Basics" }],
      materials: [material("m1", null, "2027-01-01T00:00:00.000Z")],
    });

    expect(summary.units[0].materials).toBe(0);
    expect(summary.units[0].resources).toHaveLength(0);
    expect(summary.completedUnits).toBe(0);
    expect(summary.completionPct).toBe(0);
  });

  it("sorts units by unit number", () => {
    const summary = computeSubjectSummary({
      classId: "class-1",
      className: "CSE A",
      subjectCode: "CS101",
      subjectName: "Programming",
      units: [
        { id: "u3", unitNo: 3, title: "Third" },
        { id: "u1", unitNo: 1, title: "First" },
      ],
      materials: [],
    });

    expect(summary.units.map((u) => u.unitNo)).toEqual([1, 3]);
  });
});
