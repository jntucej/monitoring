import { withIamAuth } from "@/lib/identity/authz";
import { ok, validationError } from "@/lib/identity/envelope";
import {
  SCENARIOS,
  DATASET_SIZE,
  datasetForSize,
  scenarioInput,
  simulateScenario,
  runScenarioSuite,
  type DatasetSize,
} from "@/lib/identity/scenarios";
import { z } from "zod";

export const dynamic = "force-dynamic";

const sizeSchema = z.enum(["small", "medium", "performance"]);

async function handleGET(req: Request) {
  const url = new URL(req.url);
  const sizeParam = url.searchParams.get("size") ?? "small";
  const sizeResult = sizeSchema.safeParse(sizeParam);
  if (!sizeResult.success) {
    return validationError(
      `Invalid size "${sizeParam}". Use small, medium, or performance.`,
      sizeResult.error.issues
    );
  }
  const size = sizeResult.data as DatasetSize;
  const data = datasetForSize(size);

  // Optional single-scenario focus: ?scenario=s07
  const focusId = url.searchParams.get("scenario");
  if (focusId) {
    if (!SCENARIOS.some((s) => s.id === focusId)) {
      return validationError(`Unknown scenario "${focusId}"`, { allowed: SCENARIOS.map((s) => s.id) });
    }
    const input = scenarioInput(focusId, data);
    const result = simulateScenario(focusId, data, input);
    return ok({
      size,
      dataset: { users: data.users.length, identities: data.identities.length, sessions: data.sessions.length },
      scenario: SCENARIOS.find((s) => s.id === focusId)!,
      input,
      result,
    });
  }

  // Default: the full deterministic suite for the chosen dataset size.
  return ok({
    size,
    dataset: { users: data.users.length, identities: data.identities.length, sessions: data.sessions.length },
    sizes: DATASET_SIZE,
    scenarios: runScenarioSuite(data),
  });
}

export const GET = withIamAuth("view_users", handleGET);
