/**
 * Pure seven-stage state machine for the import wizard.
 *
 * Framework-agnostic (no React) so it can be unit-tested in the node
 * environment. The React shell (ImportWizard.tsx) is a thin controller over
 * this reducer. Data integrity rules live here:
 *   - Results are only reachable after a successful commit.
 *   - Confirm requires a completed validation.
 *   - Review/compare cannot be skipped past validation.
 *   - A new source selection fully resets lifecycle state (no cross-contamination).
 */

import type {
  CommitResult,
  ImportSource,
  ImportStage,
  ParseResult,
  ValidationResult,
} from "./shared/types";

export const STAGE_ORDER: readonly ImportStage[] = [
  "context",
  "upload",
  "map",
  "validate",
  "review",
  "compare",
  "confirm",
  "results",
];

export interface WizardState {
  stage: ImportStage;
  source: ImportSource | null;
  parsed: ParseResult | null;
  validation: ValidationResult | null;
  commit: CommitResult | null;
  skipInvalid: boolean;
  error: string | null;
  loading: boolean;
}

export type WizardAction =
  | { type: "SELECT_SOURCE"; source: ImportSource }
  | { type: "PARSE_STARTED" }
  | { type: "PARSE_SUCCEEDED"; parsed: ParseResult }
  | { type: "PARSE_FAILED"; error: string }
  | { type: "MAPPING_RESOLVED"; mapping: Record<string, string> }
  | { type: "VALIDATE_STARTED" }
  | { type: "VALIDATE_SUCCEEDED"; validation: ValidationResult }
  | { type: "VALIDATE_FAILED"; error: string }
  | { type: "COMMIT_STARTED" }
  | { type: "COMMIT_SUCCEEDED"; commit: CommitResult }
  | { type: "COMMIT_FAILED"; error: string }
  | { type: "SET_SKIP_INVALID"; value: boolean }
  | { type: "NEXT" }
  | { type: "GO_TO"; stage: ImportStage }
  | { type: "RETRY" }
  | { type: "BACK" }
  | { type: "RESET" };

export const INITIAL_WIZARD_STATE: WizardState = {
  stage: "context",
  source: null,
  parsed: null,
  validation: null,
  commit: null,
  skipInvalid: false,
  error: null,
  loading: false,
};

const PREVIOUS_STAGE: Partial<Record<ImportStage, ImportStage>> = {
  upload: "context",
  map: "upload",
  validate: "map",
  review: "validate",
  compare: "review",
  confirm: "compare",
  results: "confirm",
};

function withStage(state: WizardState, stage: ImportStage, patch: Partial<WizardState> = {}): WizardState {
  return { ...state, stage, ...patch };
}

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "SELECT_SOURCE":
      // Full reset: never carry a previous source's payload/batch into a new one.
      return {
        ...INITIAL_WIZARD_STATE,
        source: action.source,
        stage: "upload",
      };

    case "PARSE_STARTED":
      return { ...state, loading: true, error: null };

    case "PARSE_SUCCEEDED":
      return {
        ...state,
        loading: false,
        parsed: action.parsed,
        // CSV sources must resolve mapping before validation; JSON (System A) does not.
        stage: action.parsed.mappingRequired ? "map" : "validate",
        error: null,
      };

    case "PARSE_FAILED":
      return { ...state, loading: false, error: action.error, parsed: null };

    case "MAPPING_RESOLVED":
      return { ...state, parsed: state.parsed ? { ...state.parsed, mapping: action.mapping } : null, stage: "validate", error: null };

    case "VALIDATE_STARTED":
      return { ...state, loading: true, error: null };

    case "VALIDATE_SUCCEEDED":
      return {
        ...state,
        loading: false,
        validation: action.validation,
        stage: "review",
        error: null,
      };

    case "VALIDATE_FAILED":
      return { ...state, loading: false, error: action.error, validation: null };

    case "COMMIT_STARTED":
      return { ...state, loading: true, error: null };

    case "COMMIT_SUCCEEDED":
      return { ...state, loading: false, commit: action.commit, stage: "results", error: null };

    case "COMMIT_FAILED":
      // Stay on confirm so the operator can correct/retry; never show results.
      return { ...state, loading: false, error: action.error, commit: null, stage: "confirm" };

    case "SET_SKIP_INVALID":
      return { ...state, skipInvalid: action.value };

    case "NEXT": {
      // Advance one stage when gated; results are only reachable via a
      // successful commit, never via NEXT.
      const next = STAGE_ORDER[STAGE_ORDER.indexOf(state.stage) + 1];
      if (!next || next === "results") return state;
      if (!canAdvanceTo(state, next)) return state;
      return withStage(state, next, { loading: false, error: null });
    }

    case "GO_TO": {
      const target = action.stage;
      const targetIdx = STAGE_ORDER.indexOf(target);
      const curIdx = STAGE_ORDER.indexOf(state.stage);
      if (targetIdx < 0) return state;
      // Forward jumps still must satisfy the target's prerequisites.
      if (targetIdx > curIdx && !canAdvanceTo(state, target)) return state;
      // Backward jumps are allowed to any stage whose data already exists.
      if (target === "map" && !(state.parsed?.mappingRequired)) return state;
      if ((target === "validate" || target === "review" || target === "compare" || target === "confirm") && !state.parsed) return state;
      if ((target === "review" || target === "compare" || target === "confirm") && !state.validation) return state;
      if (target === "results" && state.commit?.ok !== true) return state;
      return withStage(state, target, { loading: false, error: null });
    }

    case "RETRY":
      // Retry returns to the stage that produced the error.
      return { ...state, loading: false, error: null };

    case "BACK": {
      const prev = PREVIOUS_STAGE[state.stage];
      if (!prev) return state;
      // You cannot go back to map before a parsed file exists.
      if (prev === "map" && !state.parsed) return state;
      return withStage(state, prev);
    }

    case "RESET":
      return INITIAL_WIZARD_STATE;

    default:
      return state;
  }
}

/** Whether the wizard may advance from `from` to `to` given current state. */
export function canAdvanceTo(state: WizardState, to: ImportStage): boolean {
  const order = STAGE_ORDER.indexOf(to);
  if (order < 0) return false;
  switch (to) {
    case "upload":
      return state.source !== null;
    case "map":
      return state.parsed !== null && state.parsed.mappingRequired;
    case "validate":
      return state.parsed !== null && (state.parsed.mappingRequired ? state.parsed.mapping && Object.keys(state.parsed.mapping).length > 0 : true);
    case "review":
      return state.validation !== null;
    case "compare":
      return state.validation !== null;
    case "confirm":
      return state.validation !== null;
    case "results":
      // Results are only reachable after a successful commit.
      return state.commit !== null && state.commit.ok;
    default:
      return false;
  }
}

/** Stages rendered as the stepper; `results` is terminal and not re-enterable by nav. */
export function isTerminalStage(stage: ImportStage): boolean {
  return stage === "results";
}