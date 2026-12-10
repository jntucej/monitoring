---
name: esp32-serial-cli
description: "Configure ESP32 firmware CLI via USB serial on macOS."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [macos, linux]
metadata:
  hermes:
    tags: [esp32, serial, uart, esptool, embedded, firmware, macos, pyserial]
    related_skills: [node-inspect-debugger]
---

# ESP32 Serial CLI & Configuration

Configure, send commands to, and diagnose ESP32 devices running interactive
firmware shells (e.g. `esp32_nat_router_extended`, MicroPython, ESP-IDF
console) via USB serial on macOS. **The web interface on the AP interface is
the primary configuration path for multi-word / multi-argument settings** —
the serial console is unreliable for those (see
'Interactive-Shell Detection Pitfall').

## When to Use

- Communicating with an ESP32 or ESP-IDF board over `/dev/cu.usbserial-*`
  or `/dev/cu.usbmodem*`.
- Executing short single-token CLI commands (`show`, `restart`, `help`) to
  inspect or cycle Wi-Fi/NAT router firmware without connecting to its web
  interface.
- **Configuring repeater uplink/downlink WiFi** — use the web `POST /apply`
  endpoint, not the serial console (see 'Web-Interface Configuration &
  Monitoring' below).
- Diagnosing garbage/corrupted bytes on macOS serial ports.
- Flashing, reading back, and verifying bootloader / partition-table / app
  regions with esptool on OTA-capable builds.
- Benchmarking throughput, RTT latency, jitter, and packet loss on ESP32
  NAT repeaters.

## Critical Hardware & UART Pitfalls

1. **Avoid raw `stty` / non-blocking POSIX reads on macOS for interactive shells:**
   Raw `stty` plus non-blocking `os.read()` in Python frequently suffers from unhandled framing errors, baud rate mismatches, and missed prompt handshakes, manifesting as garbage ASCII/bootloader fragments.
   Use `pyserial` (`serial.Serial(port, baud, timeout=1)`). If the system Python lacks `pyserial`, run with an environment where it is present (e.g. `~/.esptool-env/bin/python3`).

2. **Always assert a clean hardware reset via DTR/RTS before interactive I/O:**
   ESP32 dev-boards with CP2102 or CH340 chips connect DTR to GPIO0 and RTS to EN/RESET. If UART state is stuck or desynchronized:
   ```python
   import serial, time
   ser = serial.Serial('/dev/cu.usbserial-0001', 115200, timeout=1)
   ser.setDTR(False); ser.setRTS(True); time.sleep(0.1)
   ser.setDTR(True); ser.setRTS(False); time.sleep(0.5)
   ```
   This triggers an orderly hardware reset and returns the UART controller to a known state.

   **Port names are per-connection, not stable between sessions.** A `usbserial`/`usbmodem` device is enumerated by the bridge's USB *serial number*, which can differ per physical cable/bridge (this user's board showed `/dev/cu.usbserial-2110` in one session and `/dev/cu.usbserial-1110` in the next). Never hardcode the port in a script — glob it at runtime: `glob.glob('/dev/cu.usbserial-*')` / `glob.glob('/dev/cu.usbmodem*')` and pass the match through. If the port you cached from an earlier session is gone, that is not a device failure — just re-enumerate.

   **DTR/RTS also enters download/bootloader mode** — the exact sequence
   `RTS=EN low, DTR=IO0 low, release EN` forces `boot:0x3 (DOWNLOAD_BOOT)`.
   Reuse it to drop into esptool without pressing BOOT:
   ```python
   ser.dtr, ser.rts = False, False   # release both
   time.sleep(0.1)
   ser.dtr, ser.rts = True, False     # EN low
   time.sleep(0.15)
   ser.dtr, ser.rts = False, True     # IO0 low
   time.sleep(0.1)
   ser.dtr, ser.rts = False, False    # pulse EN -> download boot
   time.sleep(0.6)
   ```
   Then run `esptool read_flash/write_flash`. Note: in a CH340/CP2102 bridge the
   DTR/RTS pins may be *inverted* from the classic CP210x mapping; if the above
   doesn't enter download mode, flip DTR/RTS roles and re-try — a wrong order just
   gives a plain reset, not download.

3. **Drain the bootloader log before issuing commands:**
   ESP32 ROM bootloader outputs at 115200 (or 74880 on 26MHz crystals) during CPU start. Do not send commands while `rst:0x1` and task init logs stream. Wait for the shell prompt (e.g. `esp32nre>`, `>>> `, or `esp32>`) or drain buffers for 2–3 seconds before writing.

4. **Quote multi-word or special-character arguments in firmware CLIs:**
   When SSIDs or passwords contain spaces, quotes, or special characters (e.g. `Baki's Nett` or `Airtel_My Name is patric Jane`):
   - Wrap parameters in standard double quotes: `set_sta "Baki's Nett" "1234567890"`
   - Ensure the command string terminates with `\r\n`.

5. **Direct NVS inspection / fallback when serial console is disabled:**
   If UART console output is suppressed in firmware, you can read or dump the NVS partition directly using `esptool` without destroying flash:
   ```bash
   esptool --port /dev/cu.usbserial-0001 read_flash 0x9000 0x6000 nvs_dump.bin
   ```
   Inspect strings or use `strings nvs_dump.bin` to verify whether Wi-Fi configuration keys (`ssid`, `passwd`, `ap_ssid`, `ap_passwd`) were committed to flash.

6. **Web/HTTP API fallback for parameters with special unicode / emojis:**
   Firmware UART line-parsers often truncate or misparse multibyte UTF-8 / emojis (such as `⚡️`). Use the web configuration interface (`POST http://192.168.4.1/apply`) with `application/x-www-form-urlencoded` encoded payload to reliably update hostnames or parameters with emojis and special symbols.

## Interactive-Shell Detection Pitfall

**Never gate on prompt echo to detect a command landing — it is a broken model for ESP-IDF `esp_console`/`linenoise` shells.** On `esp32_nat_router`-style builds the UART streams continuous INFO-level boot logs, and when the console has fallen back to `linenoiseSetDumbMode(1)` the prompt is NOT reliably echoed back to the sending host. A script that waits for `esp32nre>` or `>` in the read buffer will read stale log bytes or a giant idle block and conclude the command "failed" when it actually executed — or conclude it executed when it didn't. (The old "wait for the prompt" execution template below still uses prompt detection; it is wrong for these dumb-mode shells. Treat prompt detection as a *fallback* only, and verify via state, not via echo.)

Instead: for every command, send the command then poll only the **command's own log tags** (e.g. `cmd_router: AP settings toddler/babyhaveme stored.` / `STA settings ... stored.`) with a ~1.5s timeout before falling back to verification. If you cannot tell whether a command landed, **verify state from the web UI** (`curl http://192.168.4.1/advanced`, `/`, `/clients`) **or from the NVS dump** (`esptool read_flash 0x9000 0x6000` + `strings`), not from re-issuing the command — re-issuing is harmless for idempotent `set_*` commands but wastes time. If the ESP32 was just restarted, first `sleep 3-5` and drain `ser.reset_input_buffer()` until boot logs stop scrolling, then send.

**When `esp_console`/`linenoise` is in dumb mode, the send-side is the failure point, not the read-side.** A CH340/CP210x USB-serial bridge drives GPIO3 (UART RX) through level shifters and the ESP32's console loop is busy-polling; long command strings frequently arrive *truncated or byte-scrambled* (you'll see `help` become `he1p`, `set_sta` reduce to a stray `R` or `_`), while short reads of boot logs come back fine. The symptom is "Unrecognized command" with a partial/garbled echo of what you typed. **Do not fight this by retrying the console** — it is a wiring/timing characteristic of the bridge, not a bug in your script. Switch to the firmware's **web configuration interface** (`http://192.168.4.1:8080/`) or to direct NVS writes via esptool for any multi-word / multi-argument configuration. The console stays useful for short single-token commands (`show`, `restart`, `help`) when the bridge is healthy.

## Automated Execution Template

```python
import serial
import time

PORT = '/dev/cu.usbserial-0001'
BAUD = 115200

ser = serial.Serial(PORT, BAUD, timeout=1)

def exec_cmd(cmd: str, prompt: bytes = b'>'):
    ser.reset_input_buffer()
    ser.write((cmd + '\r\n').encode('utf-8'))
    time.sleep(0.5)
    buf = b''
    t0 = time.time()
    while time.time() - t0 < 3.0:
        if ser.in_waiting:
            buf += ser.read(ser.in_waiting)
            if prompt in buf:
                break
        time.sleep(0.05)
    return buf.decode('utf-8', errors='replace')

# Wait for boot stability
time.sleep(2.0)
ser.reset_input_buffer()

# Send configuration
exec_cmd('set_ap toddler babyhaveme')
exec_cmd('set_sta "Baki\'s Nett" "1234567890"')
print(exec_cmd('show'))
exec_cmd('restart')
ser.close()
```

## PlatformIO Build & Flash Pitfalls

When building and flashing ESP32 firmware via PlatformIO: (`platform = espressif32@X.Y.Z`) to
  avoid pulling a framework whose ESP-IDF version breaks compilation.
  Match the platform to the source's `sdkconfig.*` header comment
  (e.g. `ESP-IDF 5.1.2` ⇒ `espressif32@6.5.0`).

- **Verify the partition table fits the flash chip.** After editing a
  partition CSV, total sizes must stay under the physical flash size
  (4 MB ⇒ ~3.8 MB usable, leaving room for NVS + factory + OTA). Confirm the
  app partition offset with `esptool image-info` on the built
  `firmware.bin` before flashing.

- **Back up flash regions before any write.** Always `esptool read_flash`
  the partition table, NVS, and the full app bank before writing new
  firmware — NVS holds credentials and user config that a factory write
  would erase.

- **Flash the app partition only when the bootloader/partition table are
  unchanged.** Use `esptool write_flash 0x10000 <firmware.bin>`; do not
  rewrite bootloader/partition offsets unless you intentionally changed them.

- **esptool v5 CLI breakage — do not copy older `write_flash` invocations.**
  Homebrew `esptool` ≥5.0 removed several flags and renamed subcommands:
  `write_flash` is now `write-flash`, `read_flash` is now `read-flash` (old
  spellings still work but print a deprecation banner and may reject
  options), `--only-if-different` no longer exists, and `read_flash` now
  **requires an explicit output file argument** (old positional-only form
  fails with "Missing argument 'OUTPUT'"). The tool also prints its deprecation
  banner to stdout, which pollutes any script that parses stdout — check
  `returncode`, not string matching, for success.
  ```bash
  esptool -p /dev/cu.usbserial-2110 -b 115200 read-flash 0x10000 0x4000 /tmp/app.bin
  esptool -p /dev/cu.usbserial-2110 -b 115200 write-flash 0x10000 firmware.bin
  ```
  If your script targets a pinned `esptool` 4.x (e.g. via `pip install
  esptool==4.*`), the old flags are fine; just don't mix them.

- **A boot-loop with `invalid header: 0x...` after flashing is almost always
  a stale 2nd-stage bootloader, not a bad app.** The ESP32 ROM (1st stage, at
  0x0) always loads the 2nd-stage bootloader from 0x1000. If you only
  rewrote the app partition (0x10000) and left the old 2nd-stage bootloader
  in place, it will read the partition table at 0x8000, pick an OTA slot, and
  try to load the app — but if the *old* bootloader was built against a
  *different* partition layout (different `ota_0`/`ota_1` offsets, or a
  different flash size), it reads from the wrong address and prints
  `invalid header: 0x<first 4 bytes of that address>` repeatedly, RTCWDT-
  resetting in a loop. **Always check whether the bootloader at 0x0 and the
  2nd-stage bootloader at 0x1000 both match your current build** before
  assuming the app is bad.

- **On OTA-capable layouts, flashing `bootloader.bin` only to 0x0 is not
  enough.** The build's `flasher_args.json` typically lists the bootloader at
  0x1000 and the app at the OTA offset (0x10000 or later). If you flash the
  bootloader to 0x0 but the 2nd stage at 0x1000 is from a *previous* build
  with a different partition table, you get the stale-2nd-stage symptom above.
  The minimal correct flash set for an OTA layout is:
  ```bash
  esptool write-flash 0x0      bootloader.bin
  esptool write-flash 0x1000   bootloader.bin   # 2nd stage — same binary on many boards
  esptool write-flash 0x8000   partitions.bin
  esptool write-flash 0x9000   ota_data_initial.bin
  esptool write-flash 0x10000  firmware.bin     # ota_0
  ```
  Confirm the exact offsets from `.pio/build/<env>/flasher_args.json` or
  `flash_args` — never hardcode from memory.

- **esptool's final "Hard resetting via RTS pin..." can boot-loop a device
  that has a fresh but mismatched 2nd stage.** After a write-flash session
  esptool resets the chip via RTS; if that reset lands with a 2nd-stage
  bootloader that disagrees with the partition table just written, the device
  enters its RTCWDT loop and *stays* there, so later `read-flash` attempts
  look like failures (device never answers in download mode, or answers but
  the session dies mid-read). Diagnose by re-entering download mode manually
  (DTR/RTS sequence above) and reading each region one at a time; the
  fix is the correct 2nd-stage binary, not more resets. Never conclude a
  flash step failed from a later read's behavior alone — read back each
  written region in the same download-mode session before leaving it.

- **When a freshly flashed build boot-loops, diff the running bootloader
  against the build before suspecting the app.**
  ```python
  import subprocess, os
  def read(addr, size, out):
      # enter download mode, then:
      subprocess.run(['esptool','-p',PORT,'-b','115200','read-flash',
                      str(addr), str(size), out], check=True)
  read(0x1000, 0x40, '/tmp/2nd.bin')
  cur = open('/tmp/2nd.bin','rb').read()
  new = open('.pio/build/esp32/bootloader.bin','rb').read()
  print('2nd-stage matches build:', cur == new[:len(cur)])
  ```
  If `False`, the 2nd stage is stale — re-flash it from the current build's
  `bootloader.bin` (see the minimal flash set above). The ROM bootloader at
  0x0 is usually correct; the 2nd stage at 0x1000 is the one that gets left
  behind.

- **The ROM bootloader's partition table on the *previously running*
  firmware can disagree with the partition table you just wrote to 0x8000.**
  The 2nd-stage bootloader that's *currently in flash* (from the last build
  that booted successfully) reads the partition table at 0x8000 at boot and
  uses *its* declared offsets to find the app. If you wrote a new
  `partitions.bin` to 0x8000 but the 2nd stage at 0x1000 is from an older
  build that declared a *different* `ota_0` offset, the older 2nd stage will
  read the app from the *old* offset, not the one your new partition table
  declares. The boot log will show the *old* layout
  (`phy_init` at 0xf000, `ota_0` at 0x100000, etc.) because that's what the
  *running* 2nd stage knows about. **Always verify the 2nd stage at 0x1000
  matches your current build *before* trusting the new partition table.**
  A partition-table write alone does not update the 2nd stage's internal
  view of where `ota_0` lives.

- **The `bootloader.bin` in a PlatformIO ESP-IDF build is a *combined*
  1st+2nd stage binary when written to 0x0, but on OTA-capable 4 MB-flash
  layouts the 2nd stage lives at 0x1000 as a *separate* region that the
  1st stage loads via SPI. If your `bootloader.bin` is ~26 KB and you wrote
  it to 0x0, the 2nd stage may not have landed at 0x1000 at all — check
  `flasher_args.json` / `flash_args` for whether the build declares a
  separate 2nd-stage write, and if so, write it explicitly:
  ```bash
  esptool write-flash 0x0    bootloader.bin   # 1st stage (~3 KB)
  esptool write-flash 0x1000 bootloader.bin   # 2nd stage — the *same* file on
                                                # many layouts, offset by the
                                                # 1st-stage size
  ```
  If the build's `flasher_args.json` only lists one bootloader write at 0x0
  and the file is ~26 KB, the 2nd stage is embedded *inside* that 26 KB
  blob at the 1st-stage's load address (0x1000 + 0x3000 region), and writing
  the whole 26 KB to 0x0 will place it correctly. Verify by reading back
  0x1000 and diffing against the build's `bootloader.bin` as shown in the
  diagnostic snippet above.
- **NVS reads for absent keys return `ESP_ERR_NVS_NOT_FOUND`, not NULL** — call `nvs_get_str(nvs, key, NULL, &len)` first; if it returns `ESP_ERR_NVS_NOT_FOUND` the key simply hasn't been written yet. Handle this as "first write" rather than an error path.

## PlatformIO / ESP-IDF Component Build Pitfalls

- **Cross-component header dependencies in `platformio.ini` + `framework = espidf`
  projects.** When `components/<A>` needs a header from `components/<B>` (a
  sibling *local* component, not an IDF component), adding `B` to `REQUIRES`
  alone is *not* enough — the IDE's CMake component wrapper does not export
  `<B>`'s include directory to `<A>`'s compile line, so the build fails with
  `fatal error: B/B.h: No such file or directory` even though `REQUIRES B`
  is set. Two fixes, either works:
  1. In `components/<B>/CMakeLists.txt`, add an explicit export after
     `idf_component_register(...)`:
     ```cmake
     target_include_directories(${COMPONENT_TARGET} INTERFACE ${CMAKE_CURRENT_LIST_DIR})
     ```
     and keep `B` in `<A>`'s `REQUIRES`.
  2. Or, in `components/<A>/CMakeLists.txt`, add the path directly to
     `INCLUDE_DIRS`:
     ```cmake
     idf_component_register(SRCS "a.c" INCLUDE_DIRS . ${CMAKE_SOURCE_DIR}/components/<B> ...)
     ```
     (Option 1 is cleaner because it travels with the component; option 2
     hardcodes the repo layout.)

- **A sibling component's `REQUIRES` list must actually name the sibling.
  The ESP-IDF build system resolves *sibling* local components by name only
  when they are listed in `REQUIRES`; `INCLUDE_DIRS`-only paths work for the
  compile but the linker may miss the dependency's objects if the sibling
  is not a declared requirement. Prefer naming the sibling in `REQUIRES` and
  exporting its include dir via `target_include_directories(... INTERFACE ...)`
  in the sibling's own `CMakeLists.txt` (see above).**

- **After editing a `CMakeLists.txt` in a PlatformIO+ESP-IDF project, delete
  the stale build ninja file before the next `pio run`** — CMake's component
  dependency graph is cached in `.pio/build/<env>/build.ninja` and a
  `REQUIRES`/`INCLUDE_DIRS` change sometimes needs a full reconfigure to
  take effect:
  ```bash
  rm .pio/build/esp32/build.ninja   # forces CMake reconfigure on next run
  ```
  Otherwise you can spend a build cycle chasing an include that "should"
  be on the compile line but isn't, because the cached graph predates the
  edit.

- **`-Werror` + `cc1: some warnings being treated as errors` on freshly
  pulled code.** ESP-IDF projects in this user's repos enable `-Werror` by
  default; a header that was fine upstream can fail locally on an unused-
  variable or missing-include warning that the CI toolchain didn't trip on.
  When a build dies on a *warning-as-error* (not a real type error), the fix
  is usually to add the missing `#include` or `(void)var;`/`static` qualifier
  in the *local* component, not to touch upstream.

- **ESP-IDF LSP diagnostics are noise, not signal** — the clang LSP never
  receives IDF include paths; every `.c` edit shows spurious `'esp_log.h'
  file not found`, `undeclared_var_use`, etc. Ignore red underlines on
  ESP-IDF code and verify correctness with a real `pio run` / grep of the
  IDF component tree, never chase LSP errors on IDF files.

- **On a native ESP32-S3 / S2 / C3 / C6 (no USB-CDC), the console UART
  (GPIO43/44 or equivalent) is NOT the same physical port as the flashing
  UART.** A CP2102/CH340 USB-serial cable drives *only* the flashing UART
  for esptool. Once the app is running, the console is on a different pair
  of GPIOs; to talk to the running shell you need a *second* USB-serial
  bridge wired to the console GPIOs. Do not assume the same cable works
  for both flashing and interactive CLI.

## Web-Interface Configuration & Monitoring (NAT-Router-Repeater Firmware)

For the `esp32_nat_router_extended`-class firmware, the web server on the AP
interface is the *reliable* path for multi-word / multi-argument config, and
the only sane path once the USB bridge is flaky or the console is in dumb
mode:

- **One-click config**: `POST /apply` with
  `application/x-www-form-urlencoded` body fields `func=config`, `ssid`,
  `password` (uplink STA), `ap_ssid`, `ap_password` (downlink AP). The
  handler writes NVS and calls `restartByTimerinS(1)` — the device reboots
  into repeater mode ~1 s later. No reflashing, no console needed.
- **Live signal-strength poll**: `GET /api` returns
  `{"clients": N, "strength": <RSSI dBm as string>, "text": <color>}`.
  `strength` is `"0"` when the STA is not connected yet — render 0 as
  "not connected" (or -99), not a real 0 dB reading. Poll on a 2–5 s
  interval to chart uplink RSSI; a -70 dBm threshold line is the useful
  antenna-placement decision boundary. **Verify the chart generator against
  sample CSV data (offline) before wiring it to the live device** — a
  throwaway `python3` script that feeds a fake `time,rssi` CSV through the
  same code path proves the chart renders, and it takes seconds, so the
  live poll can't be the first time you see the graph. Keep the sampled CSV
  and the self-refreshing HTML side-by-side with the script so a later
  session can open the graph without the device attached.
- **The setup AP the device broadcasts before config** is whatever
  `ap_ssid`/`ap_passwd` NVS last held, else the firmware defaults (in the
  user's build: SSID `toddler`, password `havemebaby`, AP IP 192.168.4.1,
  port 8080). Connect the configuring machine's Wi-Fi to that AP, then hit
  the URLs above — no serial console involved.
- **Don't build a flashing workflow when a web apply endpoint exists** —
  the firmware already auto-restarts after `/apply`; a script that POSTs
  the form fields once and then polls `/api` is the entire one-click
  repeater solution.

## Performance & Benchmark Procedures

When evaluating ESP32 NAT repeater performance:
- **Radio constraint:** Standard ESP32 chips (ESP32-D0WD-V3) use a single half-duplex 2.4 GHz radio. Forwarding throughput saturates at ~15–16 Mbps.
- **Latency test:** `ping -c 50 -i 0.05 192.168.4.1` on macOS. Normal baseline is 3–8 ms average RTT and < 1% packet loss under low load.
- **Embedded Webserver Pipeline test:** In environments without `iperf3` compiled into firmware, run concurrent HTTP GETs against static assets (e.g. CSS files in SPIFFS/flash) using Python `ThreadPoolExecutor` to measure client-to-AP processing limits.
- **Scan results:** `/scan` triggers an asynchronous Wi-Fi scan that restarts or disconnects AP clients for ~10 seconds. Poll `/result` after reconnecting to inspect surrounding 2.4 GHz BSSIDs and RSSI values.

## Live Board Spec Sheet (onboard context for new projects)

When a user asks for 'the details of my board' / 'complete spec' / 'board-aware
context for a new project', the deliverable is a **project-agnostic hardware
spec sheet** — NOT the running project's config, and NOT datasheet prose.
Capture it live from the chip, then save it as a file the user can reuse:

1. **Reset the chip and capture the full boot log** (pyserial, drain 5–10 s).
   The boot log is the ground truth: `chip revision`, `cpu freq`,
   `ESP-IDF` version, every `heap_init` region + size, `spi_flash: detected
   chip` + `flash io` mode, `wifi:mode : sta (MAC) + softAP (MAC)`.
   Parse it into the sheet rather than trusting memory or a datasheet.
2. **Read the partition table from flash**, not from the repo CSV — the
   flashing CSV (`larger.csv` etc.) can lag the partition table actually
   written to 0x8000, and that mismatch is exactly the stale-bootloop class
   of bug documented above:
   ```bash
   esptool -p <port> -b 115200 read-flash 0x8000 0x2000 /tmp/pt.bin
   ```
   Then parse the 32-byte entries (name[16] type sub offset(4 LE) size(4 LE)
   flags) in Python and list every partition with offset + size. The ROM
   bootloader's printed table can also disagree with the on-flash table —
   trust 0x8000.
3. **Structure the sheet** with these sections, in this order:
   - Chip identity (model, chip rev, CPU + freq, flash size/mode, Wi-Fi,
     BT, ESP-IDF version) — from boot log
   - Factory MACs (STA + softAP) — from `wifi:mode` line
   - RAM layout (every `heap_init` region: start, size, purpose) — from
     boot log; note the Wi-Fi buffer budget (~30 KB) and the app-usable
     remainder
   - Flash partition table (offset + size per partition, plus 1st/2nd stage
     bootloader addresses) — from the 0x8000 read
   - GPIO map grouped as: flash-locked (GPIO 4–11 on classic ESP32),
     UART/console, JTAG, boot/reset (IO0/EN), and free-for-user — so a new
     project immediately knows which pins it may wire
   - Wi-Fi hardware capability (band, concurrent modes, max conns, TX
     power, buffer counts) — from boot log + `esp_wifi` runtime
   - Serial/USB (port name, baud, bootloader entry sequence, the RX
     reliability caveat)
   - Power rails + peak/idle current, JTAG debug tooling, NVS namespace
     convention
   - A full boot-log excerpt as reference
   - A **new-project checklist** (10–12 checkboxes: flash layout, UART
     pins, boot pins, RAM budget, NVS namespace, MACs, locked pins, LED
     pin, power supply)
4. **Save it as a file next to the project and mirror it in the repo**
   (the user keeps one on their Desktop and one committed to the
   `my-esp32-code` repo as `BOARD.md`). Two deliverables, one source of
   truth.
5. **Do not put running-config values (live SSID, passwords, live IPs)
   into the board spec** — that is the *project's* state, not the
   *board's* hardware, and it goes stale the moment the user reconfigures
   the device. The spec sheet is reusable across projects precisely because
   it is config-free. If the user pastes a config dump, treat it as
   separate from the hardware sheet.
