/**
 * Mess scan → screen colour.
 *
 * The counter screen has exactly three states and they must not drift between
 * the scanner component and the result overlay:
 *
 *   green  — verified + served (outcome "ok")
 *   amber  — the student is not registered for today's meal (outcome
 *            "not_registered"); the operator should not turn them away, they
 *            need a manual override / mess-office check
 *   red    — everything else: already used, expired, wrong session, tampered,
 *            malformed, network failure
 *
 * Kept as a pure function so the rule is testable without a camera.
 */
export type MessResultTone = "green" | "red" | "amber";

export function toneForOutcome(outcome: string | null | undefined): MessResultTone {
  if (outcome === "ok") return "green";
  if (outcome === "not_registered") return "amber";
  return "red";
}

const RED_TITLES: Record<string, string> = {
  duplicate: "Already Used",
  expired: "Token Expired",
  wrong_session: "Outside Meal Window",
  tampered: "Invalid Token",
  invalid_code: "Invalid Token",
  wrong_device: "Wrong Station",
};

/** Human heading for a result. Green is handled by the screen itself. */
export function titleForResult(
  tone: MessResultTone,
  outcome: string | null | undefined,
): string {
  if (tone === "amber") return "Not Registered";
  if (tone === "green") return "Confirmed";
  return (outcome && RED_TITLES[outcome]) || "Not Accepted";
}
