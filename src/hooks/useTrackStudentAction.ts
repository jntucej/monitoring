"use client";

import { useCallback } from "react";
import {
  useStudentSearchContextStore,
  type StudentActionSignal,
} from "@/stores/studentSearchContextStore";

export function useTrackStudentAction() {
  const recordAction = useStudentSearchContextStore((s) => s.recordAction);
  const setLiveContext = useStudentSearchContextStore((s) => s.setLiveContext);

  const track = useCallback(
    (
      signal: Omit<StudentActionSignal, "id" | "timestamp">,
      contextPatch?: Partial<{
        activeSubjectCode: string | null;
        activePassTicket: string | null;
        activeMealWindow: string | null;
        activeRoute: string;
      }>
    ) => {
      recordAction(signal);
      if (contextPatch) {
        setLiveContext(contextPatch);
      }
    },
    [recordAction, setLiveContext]
  );

  return { track };
}
