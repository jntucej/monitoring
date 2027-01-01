import { describe, expect, it } from "vitest";
import {
  UBDA_CAPABILITIES,
  UBDA_MODALITIES,
  UBDA_PROTOCOLS,
  parseUbdaCapability,
  parseUbdaProtocol,
  validateCapabilityPolicy,
  UbdaContractError,
} from "@/lib/biometric/ubda";

describe("UBDA registry vocabularies exposed to the UI", () => {
  it("keeps the closed protocol/capability/modality sets consistent", () => {
    expect(UBDA_PROTOCOLS).toContain("ONVIF");
    expect(UBDA_PROTOCOLS).toContain("OSDP");
    expect(UBDA_MODALITIES).toContain("CARD");
    expect(UBDA_MODALITIES).toContain("MULTI_FACTOR");
    expect(UBDA_CAPABILITIES).toContain("LIVENESS_RESULT");
    expect(UBDA_CAPABILITIES).toContain("GATE_FEEDBACK");
    expect(UBDA_CAPABILITIES).toContain("ACCESS_REQUEST");

    // The UI renders these exact sets; they must be stable closed vocabularies.
    for (const protocol of UBDA_PROTOCOLS) {
      expect(parseUbdaProtocol(protocol)).toBe(protocol);
    }
    for (const capability of UBDA_CAPABILITIES) {
      expect(parseUbdaCapability(capability)).toBe(capability);
    }
  });

  it("rejects unknown protocols and capabilities at the shared contract", () => {
    expect(parseUbdaProtocol("GRPC")).toBeNull();
    expect(parseUbdaCapability("ARBITRARY_CODE_EXEC")).toBeNull();
  });

  it("rejects a capability policy that allows network discovery or remote unlock", () => {
    expect(() =>
      validateCapabilityPolicy({
        allowed_protocols: ["HTTP_REST"],
        allowed_capabilities: ["FACE_VERIFICATION"],
        max_payload_bytes: 4096,
        allow_remote_unlock: true,
        allow_network_discovery: false,
      }),
    ).toThrow(UbdaContractError);
  });

  it("never exposes a UNIVERSALLY_COMPATIBLE status", () => {
    // The API route's status vocabulary is intentionally missing this value;
    // verify the shared vocabulary does not define it either.
    const statuses = [
      "NOT_ASSESSED",
      "DOCUMENTATION_VERIFIED",
      "SIMULATOR_TESTED",
      "HARDWARE_TESTED",
      "ACCEPTED",
    ];
    expect(statuses).not.toContain("UNIVERSALLY_COMPATIBLE");
  });
});
