import { AcademicConfigAdapter } from "./AcademicConfigAdapter";
import { StudentImportAdapter } from "./StudentImportAdapter";
import { StaffImportAdapter } from "./StaffImportAdapter";
import type { ImportLifecycle, ImportSource } from "../shared/types";
import type { JsonClient } from "./http";

export { AcademicConfigAdapter } from "./AcademicConfigAdapter";
export { StudentImportAdapter } from "./StudentImportAdapter";
export { StaffImportAdapter } from "./StaffImportAdapter";
export { RowImportAdapter } from "./RowImportAdapter";

export const SOURCE_LABELS: Record<ImportSource, string> = {
  "academic-config": "Academic configuration",
  students: "Students",
  staff: "Staff",
};

export const SOURCE_REQUIRES_MAPPING: Record<ImportSource, boolean> = {
  "academic-config": false,
  students: true,
  staff: true,
};

export const SOURCE_ORDER: ImportSource[] = ["academic-config", "students", "staff"];

/** Build the lifecycle adapter for a source, with an injectable HTTP client for tests. */
export function buildAdapter(source: ImportSource, http?: JsonClient): ImportLifecycle {
  switch (source) {
    case "academic-config":
      return new AcademicConfigAdapter(http);
    case "students":
      return new StudentImportAdapter(http);
    case "staff":
      return new StaffImportAdapter(http);
    default: {
      const _exhaustive: never = source;
      throw new Error(`Unsupported import source: ${String(_exhaustive)}`);
    }
  }
}