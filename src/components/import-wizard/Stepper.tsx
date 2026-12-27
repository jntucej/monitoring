// Stepper: the seven decisions + context/results, URL-free but keyboard-accessible.
import type { ImportStage } from "../shared/types";
import { STAGE_ORDER } from "../importWizardState";

const LABEL: Record<ImportStage, string> = {
  context: "Context",
  upload: "Upload",
  map: "Map",
  validate: "Validate",
  review: "Review",
  compare: "Compare",
  confirm: "Confirm",
  results: "Results",
};

interface StepperProps {
  current: ImportStage;
  /** Only earlier/reachable stages accept a click (back navigation). */
  onGoTo: (stage: ImportStage) => void;
  reachable: (stage: ImportStage) => boolean;
}

export function Stepper({ current, onGoTo, reachable }: StepperProps) {
  const currentIdx = STAGE_ORDER.indexOf(current);
  return (
    <ol className="flex items-center gap-1 overflow-x-auto pb-1" aria-label="Import progress">
      {STAGE_ORDER.map((stage, i) => {
        const idx = STAGE_ORDER.indexOf(stage);
        const isCurrent = stage === current;
        const isDone = idx < currentIdx;
        const clickable = reachable(stage) && idx <= currentIdx;
        return (
          <li key={stage} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => clickable && onGoTo(stage)}
              disabled={!clickable}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`${LABEL[stage]} stage${isCurrent ? " (current)" : ""}`}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                isCurrent
                  ? "bg-action-primary/10 text-action-primary"
                  : isDone
                    ? "text-text-muted hover:bg-surface-hover"
                    : "text-text-muted/60"
              }`}
            >
              <span
                aria-hidden
                className={`grid size-5 place-items-center rounded-full text-[10px] font-semibold ${
                  isCurrent
                    ? "bg-action-primary text-white"
                    : isDone
                      ? "bg-action-success/20 text-action-success"
                      : "bg-elevated text-text-muted"
                }`}
              >
                {isDone ? "✓" : i + 1}
              </span>
              <span className="hidden sm:inline">{LABEL[stage]}</span>
            </button>
            {i < STAGE_ORDER.length - 1 && (
              <span aria-hidden className="h-px w-3 bg-border sm:w-6" />
            )}
          </li>
        );
      })}
    </ol>
  );
}