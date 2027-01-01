import { describe, expect, it } from "vitest";
import {
  SIMULATED_ACME_ADAPTER,
  SIMULATED_ZYRA_ADAPTER,
  UbdaContractError,
  canonicalEventId,
  isSafeSlug,
  negotiateCapabilities,
  normalizeSimulatedAcme,
  normalizeSimulatedPollara,
  normalizeSimulatedZyra,
  opaqueIdentityReference,
  parseUbdaCapability,
  parseUbdaProtocol,
  rejectForbiddenBiometricMaterial,
  sha256Hex,
  validateCapabilityPolicy,
  validateDeviceDescriptor,
  type UbdaCapabilityPolicy,
  type UbdaDeviceDescriptor,
} from "@/lib/biometric/ubda";

const policy: UbdaCapabilityPolicy = {
  allowed_protocols: ["HTTP_REST", "MQTT", "WEBHOOK", "TCP", "USB_SERIAL", "VENDOR_SDK", "OSDP", "ONVIF"],
  allowed_capabilities: [
    "FACE_VERIFICATION",
    "FINGERPRINT_VERIFICATION",
    "CONFIDENCE_SCORE",
    "DIRECTION_DETECTION",
    "EVENT_SEQUENCE",
    "OFFLINE_BUFFERING",
    "HEARTBEAT",
    "ONVIF_DISCOVERY",
  ],
  required_capabilities: [],
  max_payload_bytes: 64 * 1024,
  allow_remote_unlock: false,
  allow_network_discovery: false,
};

const acmeDevice: UbdaDeviceDescriptor = {
  device_code: "SIM-ACME-FACE-1",
  vendor: "SIM-ACME",
  model: "SIM-FACE-REST",
  firmware_version: "0.1.0-sim",
  protocol: "HTTP_REST",
  endpoint_ref: "endpoint:acme-face-1",
  modalities: ["FACE"],
  capabilities: [
    "FACE_VERIFICATION",
    "CONFIDENCE_SCORE",
    "DIRECTION_DETECTION",
    "EVENT_SEQUENCE",
    "OFFLINE_BUFFERING",
    "HEARTBEAT",
  ],
};

const zyraDevice: UbdaDeviceDescriptor = {
  device_code: "SIM-ZYRA-FINGER-1",
  vendor: "SIM-ZYRA",
  model: "SIM-FP-MQTT",
  firmware_version: "0.1.0-sim",
  protocol: "MQTT",
  endpoint_ref: "endpoint:zyra-fp-1",
  modalities: ["FINGERPRINT"],
  capabilities: [
    "FINGERPRINT_VERIFICATION",
    "CONFIDENCE_SCORE",
    "DIRECTION_DETECTION",
    "EVENT_SEQUENCE",
    "OFFLINE_BUFFERING",
    "HEARTBEAT",
  ],
};

function acmePayload(eventId: string, matched = true) {
  return {
    schema: "sim.acme-face.rest/v1",
    gate_hint: "UNTRUSTED",
    event: {
      id: eventId,
      kind: matched ? "face.match" : "face.nomatch",
      occurred_at: "2026-01-01T00:00:00Z",
      lane: "IN",
      subject: matched ? { face_token: "EMP-1001" } : {},
      match: { matched, score: matched ? 0.97 : 0.21 },
    },
  };
}

function zyraPayload(msgId: string, passed = true) {
  return {
    v: 2,
    msg_id: msgId,
    ts_ms: 1_767_225_600_000,
    event: "fp_verify",
    outcome: passed ? "pass" : "fail",
    score: passed ? 88.5 : 31,
    ...(passed ? { badge: { uid: "FP-2002" } } : {}),
    door: "entry",
    seq: 7,
  };
}

describe("UBDA capability registry and policy", () => {
  it("parses only allowlisted protocols and capabilities", () => {
    expect(parseUbdaProtocol("http")).toBe("HTTP_REST");
    expect(parseUbdaProtocol("tcp_ip")).toBe("TCP");
    expect(parseUbdaProtocol("serial")).toBe("USB_SERIAL");
    expect(parseUbdaProtocol("sdk")).toBe("VENDOR_SDK");
    expect(parseUbdaProtocol("grpc")).toBeNull();
    expect(parseUbdaCapability("face_verification")).toBe("FACE_VERIFICATION");
    expect(parseUbdaCapability("ARBITRARY_CODE_EXEC")).toBeNull();
  });

  it("rejects unknown, disallowed and ONVIF biometric capabilities", () => {
    const unknown = { ...acmeDevice, capabilities: ["FACE_VERIFICATION", "EVIL_EXEC"] };
    expect(() => validateDeviceDescriptor(unknown)).toThrow(UbdaContractError);

    const invalidProtocol = { ...acmeDevice, protocol: "GRPC" as never };
    expect(() => validateDeviceDescriptor(invalidProtocol)).toThrow(UbdaContractError);

    const onvifAdapter = {
      adapter_id: "sim.onvif",
      vendor: "SIM-ONVIF",
      protocol: "ONVIF" as const,
      adapter_version: "0.1.0-sim",
      supported_capabilities: ["ONVIF_DISCOVERY", "FACE_VERIFICATION"] as const,
    };
    expect(() =>
      negotiateCapabilities(
        { ...acmeDevice, protocol: "ONVIF", capabilities: ["ONVIF_DISCOVERY"] },
        { ...onvifAdapter, supported_capabilities: [...onvifAdapter.supported_capabilities] },
        policy,
      ),
    ).toThrow(/ONVIF/);
  });

  it("forbids active network discovery and remote unlock", () => {
    expect(() => validateCapabilityPolicy({ ...policy, allow_network_discovery: true })).toThrow(
      /network discovery/,
    );
    expect(() => validateCapabilityPolicy({ ...policy, allow_remote_unlock: true })).toThrow(
      /remote unlock/,
    );
    expect(() =>
      validateCapabilityPolicy({
        ...policy,
        required_capabilities: ["TAMPER_REPORTING"],
      }),
    ).toThrow(/required capabilities/);
  });

  it("negotiates two simulated vendors and rejects disallowed or unsupported capabilities", () => {
    const acme = negotiateCapabilities(acmeDevice, SIMULATED_ACME_ADAPTER, policy);
    expect(acme.compatible).toBe(true);
    expect(acme.agreed_capabilities).toContain("FACE_VERIFICATION");

    const zyra = negotiateCapabilities(zyraDevice, SIMULATED_ZYRA_ADAPTER, policy);
    expect(zyra.compatible).toBe(true);
    expect(zyra.agreed_capabilities).toContain("FINGERPRINT_VERIFICATION");

    const unsupported = negotiateCapabilities(
      { ...acmeDevice, capabilities: [...acmeDevice.capabilities, "TAMPER_REPORTING"] },
      SIMULATED_ACME_ADAPTER,
      policy,
    );
    expect(unsupported.compatible).toBe(false);
    expect(unsupported.issues.join(" ")).toMatch(/does not support TAMPER_REPORTING/);

    const restricted: UbdaCapabilityPolicy = {
      ...policy,
      allowed_capabilities: ["FACE_VERIFICATION", "CONFIDENCE_SCORE"],
    };
    const blocked = negotiateCapabilities(acmeDevice, SIMULATED_ACME_ADAPTER, restricted);
    expect(blocked.compatible).toBe(false);
    expect(blocked.policy_violations.join(" ")).toMatch(/DIRECTION_DETECTION/);

    const wrongProtocol = negotiateCapabilities(
      { ...zyraDevice, protocol: "HTTP_REST" },
      SIMULATED_ACME_ADAPTER,
      policy,
    );
    expect(wrongProtocol.compatible).toBe(false);
  });
});

describe("UBDA normalization across two simulated manufacturers", () => {
  it("computes deterministic hashes compatible with the Rust gateway", () => {
    expect(sha256Hex("EMP-1001")).toBe(
      "0bdb45eae1e03176aa652e8194de1572dd90e3f87058a4fec220d52d18025133",
    );
    expect(canonicalEventId("SIM-ACME-FACE-1", "sim.acme-face.rest", "acme-evt-0001")).toBe(
      "ubda-62ae2ab2f908c416073d0003900cf6df",
    );
    expect(opaqueIdentityReference("sim.acme-face.rest", "EMP-1001")).toBe(
      "vref:sim.acme-face.rest:0bdb45eae1e03176aa652e8194de1572dd90e3f87058a4fec220d52d18025133",
    );
  });

  it("normalizes ACME nested face payload to the CEJOS event contract", () => {
    const event = normalizeSimulatedAcme(
      {
        device_code: "SIM-ACME-FACE-1",
        gate_code: "GATE-1",
        adapter_id: "sim.acme-face.rest",
        max_payload_bytes: 64 * 1024,
      },
      { payload: JSON.stringify(acmePayload("acme-evt-0001")) },
    );
    expect(event.event_id).toBe("ubda-62ae2ab2f908c416073d0003900cf6df");
    expect(event.event_type).toBe("VERIFICATION");
    expect(event.verification_result).toBe("MATCH");
    expect(event.credential_type).toBe("FACE");
    expect(event.gate_code).toBe("GATE-1");
    expect(event.confidence).toBe(0.97);
    expect(event.direction).toBe("IN");
    expect(event.captured_at).toBe("2026-01-01T00:00:00.000Z");
    expect(event.credential_reference).not.toContain("EMP-1001");
    expect(event.metadata.simulated).toBe(true);
  });

  it("normalizes ZYRA flat fingerprint payload with epoch millis and percentage score", () => {
    const event = normalizeSimulatedZyra(
      {
        device_code: "SIM-ZYRA-FINGER-1",
        gate_code: "GATE-2",
        adapter_id: "sim.zyra-fp.mqtt",
        max_payload_bytes: 64 * 1024,
      },
      { payload: JSON.stringify(zyraPayload("zyra-msg-0001")) },
    );
    expect(event.event_id).toMatch(/^ubda-[0-9a-f]{32}$/);
    expect(event.verification_result).toBe("MATCH");
    expect(event.credential_type).toBe("FINGERPRINT");
    expect(event.confidence).toBeCloseTo(0.885);
    expect(event.direction).toBe("IN");
    expect(event.sequence_number).toBe(7);
    expect(event.captured_at).toBe("2026-01-01T00:00:00.000Z");
    expect(event.credential_reference).toMatch(/^vref:sim\.zyra-fp\.mqtt:[0-9a-f]{64}$/);
    expect(event.credential_reference).not.toContain("FP-2002");

    const repeat = normalizeSimulatedZyra(
      {
        device_code: "SIM-ZYRA-FINGER-1",
        gate_code: "GATE-2",
        adapter_id: "sim.zyra-fp.mqtt",
        max_payload_bytes: 64 * 1024,
      },
      { payload: JSON.stringify(zyraPayload("zyra-msg-0001")) },
    );
    expect(repeat.event_id).toBe(event.event_id);
    expect(repeat.credential_reference).toBe(event.credential_reference);
  });

  it("maps no-match events without emitting a credential reference", () => {
    const acme = normalizeSimulatedAcme(
      {
        device_code: "SIM-ACME-FACE-1",
        gate_code: "GATE-1",
        adapter_id: "sim.acme-face.rest",
        max_payload_bytes: 64 * 1024,
      },
      { payload: JSON.stringify(acmePayload("acme-evt-2", false)) },
    );
    expect(acme.verification_result).toBe("NO_MATCH");
    expect(acme.credential_reference).toBeNull();

    const zyra = normalizeSimulatedZyra(
      {
        device_code: "SIM-ZYRA-FINGER-1",
        gate_code: "GATE-2",
        adapter_id: "sim.zyra-fp.mqtt",
        max_payload_bytes: 64 * 1024,
      },
      { payload: JSON.stringify(zyraPayload("zyra-msg-2", false)) },
    );
    expect(zyra.verification_result).toBe("NO_MATCH");
    expect(zyra.credential_reference).toBeNull();
  });

  it("rejects raw biometric material, malformed payloads and payload limits", () => {
    const context = {
      device_code: "SIM-ACME-FACE-1",
      gate_code: "GATE-1",
      adapter_id: "sim.acme-face.rest",
      max_payload_bytes: 512,
    };
    expect(() =>
      normalizeSimulatedAcme(context, {
        payload: JSON.stringify({ ...acmePayload("acme-evt-3"), template: "raw-template" }),
      }),
    ).toThrow(/raw biometric material/);
    expect(() =>
      normalizeSimulatedAcme(context, {
        payload: JSON.stringify({
          ...acmePayload("acme-evt-3"),
          event: { ...acmePayload("acme-evt-3").event, face_data: "data:image/png;base64,AA" },
        }),
      }),
    ).toThrow(/raw biometric material/);
    expect(() => normalizeSimulatedAcme(context, { payload: "{not-json" })).toThrow(
      /invalid JSON/,
    );
    expect(() =>
      normalizeSimulatedAcme(context, { payload: "x".repeat(600) }),
    ).toThrow(/payload exceeds limit/);
    expect(() =>
      rejectForbiddenBiometricMaterial({ nested: [{ "fingerprint_template": "abc" }] }),
    ).toThrow(/raw biometric material/);
    expect(() =>
      normalizeSimulatedAcme(context, {
        payload: JSON.stringify({ ...acmePayload("acme-evt-4"), schema: "sim.acme-face.rest/v9" }),
      }),
    ).toThrow(/unsupported ACME schema/);
  });

  it("normalizes a third simulated manufacturer (POLLARA multi-factor TCP) without core changes", () => {
    const context = {
      device_code: "SIM-POLLARA-1",
      gate_code: "GATE-3",
      adapter_id: "sim.pollara-card.tcp",
      max_payload_bytes: 64 * 1024,
    };
    const match = normalizeSimulatedPollara(context, {
      payload: JSON.stringify({
        v: 3,
        id: "pollara-evt-0001",
        ts_unix: 1_767_225_600,
        kind: "mf_verify",
        outcome: "pass",
        score: 0.92,
        subject: { fp_ref: "MF-3003", card_ref: "MF-3003" },
        door: "out",
        seq: 42,
      }),
    });
    expect(match.event_type).toBe("VERIFICATION");
    expect(match.verification_result).toBe("MATCH");
    expect(match.credential_type).toBe("MULTI_FACTOR");
    expect(match.direction).toBe("OUT");
    expect(match.confidence).toBe(0.92);
    expect(match.sequence_number).toBe(42);
    expect(match.credential_reference).toMatch(
      /^vref:sim\.pollara-card\.tcp:[0-9a-f]{64}$/,
    );
    expect(match.credential_reference).not.toContain("MF-3003");
    expect(match.metadata.simulated).toBe(true);

    const liveness = normalizeSimulatedPollara(context, {
      payload: JSON.stringify({
        v: 3,
        id: "pollara-evt-0002",
        ts_unix: 1_767_225_600,
        kind: "mf_verify",
        outcome: "liveness_fail",
        score: 0.11,
        door: "out",
      }),
    });
    expect(liveness.verification_result).toBe("LIVENESS_FAILED");
    expect(liveness.credential_reference).toBeNull();
    expect(liveness.metadata.liveness_result).toBe("FAILED");

    expect(() =>
      normalizeSimulatedPollara(context, {
        payload: JSON.stringify({
          v: 3,
          id: "pollara-evt-0003",
          ts_unix: 1_767_225_600,
          kind: "mf_verify",
          outcome: "pass",
          score: 1.7,
          subject: { fp_ref: "MF-3003" },
        }),
      }),
    ).toThrow(/score must be between 0 and 1/);
    expect(() =>
      normalizeSimulatedPollara(context, {
        payload: JSON.stringify({
          v: 99,
          id: "pollara-evt-0004",
          ts_unix: 1_767_225_600,
          kind: "mf_verify",
          outcome: "pass",
          score: 0.5,
        }),
      }),
    ).toThrow(/unsupported POLLARA payload version/);
  });

  it("keeps device and adapter slugs safe", () => {
    expect(isSafeSlug("SIM-ACME-1", 3, 80)).toBe(true);
    expect(isSafeSlug("bad code", 3, 80)).toBe(false);
    expect(() =>
      validateDeviceDescriptor({ ...acmeDevice, endpoint_ref: "https://vendor.example/device" }),
    ).toThrow(/opaque reference/);
  });
});
