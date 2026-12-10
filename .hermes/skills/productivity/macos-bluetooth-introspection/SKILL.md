---
name: macos-bluetooth-introspection
description: "Check a connected macOS Bluetooth device state."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [macos]
metadata:
  hermes:
    tags: [macos, bluetooth, corebluetooth, hardware, diagnostics, audio]
    related_skills: [macos-disk-cleanup]
---

# macOS Bluetooth Introspection

Answer "what state is my connected BT device in, and what is it actually supporting" using the
host side of the link. The marketing spec is not the device — verify against what the Mac sees.

## When to Use

- User asks to check/inspect a connected Bluetooth device (headset, earbuds, keyboard, phone, speaker) on this Mac.
- User asks whether a connected device supports a feature (transparency/ambient, ANC, a codec, multi-point) and wants host-side evidence, not the spec sheet.
- User wants to confirm link health (codec, bitrate, RSSI, battery, error rate) of a live device.

## When NOT to Use

- The question is purely about a device's *firmware-side* setting (e.g. "is ANC currently on"). The host cannot read that; state the boundary and stop.
- "Does model X have feature Y" with the device not connected — that's a spec lookup against the vendor source, not a host probe.

## Standing rules (apply every run)

- **The host sees the link, not the device firmware.** Codec, bitrate, RSSI, battery, and
  service UUIDs are all *host-side* state — reliable. Whether a feature is *enabled on the
  earbud* (ANC on/off, transparency active) is firmware-side and NOT always exposed; state the
  boundary plainly instead of pretending the host can read it.
- **Feature claims: cross-check the primary source.** For consumer hardware, the vendor's
  official listing/manual is primary. Aggregator spec sheets (Smartprix, Croma, etc.) carry
  copy-paste errors — a feature they list may not be in the device. Mark 'spec claims X' vs
  'verified X' distinctly. Do NOT present an aggregator's claim as confirmed.
- **Report the boundary of what you can prove.** 'The Mac sees A2DP+HFP, no vendor GATT
  service' is a real finding, not a failure. Say so.

## The three evidence layers (cheapest → deepest)

### 1. `system_profiler` — connection snapshot

```bash
system_profiler SPBluetoothDataType 2>/dev/null
```

Gives: controller state, each device's `Address`, `Minor Type`, `RSSI`, `Firmware Version`
(when exposed), and the **`Services:` bitmask string** — e.g. `0x800019 < HFP AVRCP A2DP ACL >`.
Decode the flags:

| Flag | Meaning |
|---|---|
| `HFP` | Hands-Free Profile (calls, voice) |
| `AVRCP` | Audio/Video Remote Control (playback, volume) |
| `A2DP` | Advanced Audio (high-quality music stream) |
| `ACL` | Active Connection Link (a classic link is up) |
| `AACP` | Apple Audio Configuration Protocol (Apple-only; its ABSENCE is normal on third-party buds — not an error) |

Presence of `ACL` in `Connected:` = link is up. RSSI `-55` ≈ good; `-75`+ is weak/range.
`Firmware Version: 0.0.0` is the host's placeholder, not the real firmware.

### 2. `log show` — the real link state (audio + battery + errors)

`system_profiler` is a snapshot with no audio detail. The live truth is in `bluetoothd`.
Run the command in the terminal, then narrow the returned text with `search_files` (content
search) instead of chaining pipes — the terminal already saves the full output to a file:

```bash
log show --last 2m 2>/dev/null
```

Then `search_files` the saved output for the exact device name, and skip `duetexpertd`/`anchor`
noise lines.

Read for, in the output:
- `CBPowerSource ... Nm '<name>' ... Present yes, MaxC 100%, Battery -80%` → **device battery** (`-80%` = 80% charge)
- `[com.apple.bluetooth:Server.A2DP] adjustBitRateForMac - Adjusting Bitrate for <name>` → audio is flowing on A2DP
- `Codec: AAC-LC, Rate: 224000 bps ...` → **live codec + bitrate**
- `SNR: 49` → link signal quality (higher = better)
- `AppManager::serviceEvent ... BTServiceSpecificEvent` → app-level events; a burst of repeated identical errors is a stuck-link warning
- `No AACP` / `BundleID does not exist` lines are routine noise on third-party headsets — ignore unless debugging an Apple feature.

Filter the saved output with the exact device name as it appears in `system_profiler`.

### 3. CoreBluetooth Swift probe — GATT service discovery (optional)

Use when you need to know whether a device exposes any vendor GATT service a host could
control (the only way to confirm a host-toggleable feature exists). A classic-BT-only headset
advertising nothing is a valid, expected answer — it just means the host has no GATT control
surface, so the feature is firmware-side.

**Compile pitfalls (these bit hard):**
- The Swift `CoreBluetooth` overlay **omits** `kCBPeripheralName`,
  `kCBAdvertisementDataServiceUUIDs`, and `CBCentralManagerScanOptionAllowDuplicatedKey`.
  **Use raw string keys**: `"kCBPeripheralName"`, `"kCBAdvertisementDataServiceUUIDs"`,
  `"kCBScanOptionAllowDuplicatedKey"`. The constant form fails to compile on current CLT.
- Do NOT `s.queue.wait()` on a non-serial `DispatchQueue` — drive the probe with
  `RunLoop.main.run()` and an `asyncAfter` that calls `mgr.stopScan()` + `exit(0)`.
- Run with `swift file.swift` (compile + run in one step; no separate `swiftc -o`).

A working probe skeleton lives in `scripts/bt_scan.swift`.

## Reporting shape

1. **Connection**: device name, RSSI, link up/down, battery (from layer 2).
2. **Audio**: live codec + bitrate (from layer 2) — this proves the audio path.
3. **Feature verdict**: for the feature asked about, state whether the host exposes a control
   surface (vendor GATT? AACP?) or whether it's firmware-side. Give the boundary plainly.
4. **If the answer is 'the device lacks the feature'**, say so with the cross-check that got
   you there (primary source + host evidence), and name the sibling/alt device that does have it.

Do not fabricate a 'fix' for a missing hardware feature. 'It's not there' is the correct
finding when the evidence supports it.

## Pitfalls (costly ones, each with WHY)

- **Trusting an aggregator spec sheet over the vendor source.** 'Transparency mode' listed on a
  price-comparison site is not proof the earbud has it. Aggregators copy-paste across a
  product family. Verify against the vendor listing/manual; absence in the *primary* source is
  strong evidence it's not in the device.
- **Confusing 'no GATT service' with 'broken device'.** A classic-BT-only headset that
  advertises no GATT service is normal, not a fault. An empty probe result is a valid finding:
  the host has no feature-toggle surface for that device.
- **Reading `-80%` battery as '80% lost'.** The `Battery -80%` field in the `CBPowerSource`
  line means **80% charge** (it's signed, not a loss percentage).
- **Presenting the firmware-side truth as if the host read it.** The host cannot read 'ANC is
  currently on'. It sees link, audio, advertised services. State that boundary explicitly.
- **Chaining `log show` through multiple `head`/`tail`/`grep` pipes.** The terminal auto-truncates
  and saves the full output to a file; run `log show` once, then narrow the saved text with
  `search_files` on the device name. Don't stack pipes that drop the lines you need.

## Verification

Before calling a probe 'done':
- [ ] Layer 1 confirms the device is in `Connected:` with an RSSI and a Services string.
- [ ] Layer 2 confirms a live audio line (codec + bitrate) if audio is expected, and battery.
- [ ] The feature question is answered with host-side evidence AND the primary-source
      cross-check, and the boundary of what is/wasn't readable is stated.
