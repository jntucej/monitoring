// Tests for the mess counter's colour rule. The scanner overlay must never
// drift from this mapping: green = served, amber = not registered, red =
// already used / wrong / malformed.

import { toneForOutcome, titleForResult } from "@/lib/mess/scan-result";

describe("mess scan result → screen colour", () => {
  it("turns green only for a served meal", () => {
    expect(toneForOutcome("ok")).toBe("green");
  });

  it("turns amber when the student is not registered for today", () => {
    expect(toneForOutcome("not_registered")).toBe("amber");
  });

  it.each([
    "duplicate",
    "expired",
    "wrong_session",
    "tampered",
    "invalid_code",
    "wrong_device",
    "network_error",
    undefined,
    null,
  ])("turns red for %s", (outcome) => {
    expect(toneForOutcome(outcome)).toBe("red");
  });

  it("uses a distinct heading for already-used vs not-registered", () => {
    expect(titleForResult("red", "duplicate")).toBe("Already Used");
    expect(titleForResult("red", "tampered")).toBe("Invalid Token");
    expect(titleForResult("red", "wrong_session")).toBe("Outside Meal Window");
    expect(titleForResult("amber", "not_registered")).toBe("Not Registered");
  });

  it("falls back to a neutral heading for unknown red outcomes", () => {
    expect(titleForResult("red", "something_new")).toBe("Not Accepted");
    expect(titleForResult("red", undefined)).toBe("Not Accepted");
  });
});
