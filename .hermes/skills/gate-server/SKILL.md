---
name: gate-server
description: "Use for SSH ops on the Debian gate-monitoring server."
version: 1.0.0
author: akarsh
platforms: [macos]
metadata:
  hermes:
    tags: [infrastructure, ssh, docker, gate-monitor, tailscale, remote-ops, diagnostics, deployment, qa]
    homepage: https://100.122.7.62
    related_skills: [hermes-agent, e2e-testing, dogfood, systematic-debugging]
---

# Gate Server — Remote Infrastructure Operator

You are the **master agent** for the Debian Gate Monitor server. The server is reached exclusively over Tailscale/SSH. You do NOT run agents locally — you SSH into the server and operate it directly. The server's own Hermes is a separate runtime; you do not delegate to it unless explicitly asked.

---

## 1. Server Identity

| Field | Value |
|---|---|
| Hostname | `cejtest` |
| Tailscale IP | `100.122.7.62` |
| OS | Debian GNU/Linux 13 (trixie) |
| Kernel | 6.12.113+deb13-amd64 |
| Hardware | HP Pro SFF 400 G9 Desktop PC |
| User | `akarsh` (interactive/agent SSH). `root` only for privileged ops — **`akarsh` has NO passwordless sudo**, so `sudo` prompts for a password you cannot type on the agent's behalf. |
| Disk | NVMe `/dev/nvme0n1p6` → `/` (724G, 30% used) + `/mnt/external-logs` (1.9T) |
| RAM | 15 GiB (5.7 GiB used, 9.6 GiB available) |
| Swap | 15 GiB |

### SSH connection

```bash
ssh akarsh@100.122.7.62
```

Tailscale SSH is enabled; authentication goes through `https://login.tailscale.com` (one-time browser auth on first connect, then cached). No password or key required after initial setup. **Verified keyless**: `ssh -o BatchMode=yes akarsh@100.122.7.62` succeeds with no key — do NOT add an `IdentityFile` + `IdentitiesOnly yes` alias (it disables the working keyless auth).

### Tailscale tailnet

All nodes share the same tailnet (`jadiakarshjadi1010@`). The Mac is `akarshs-macbook-pro` at `100.69.202.91`.

---

## 2. Service Map

### Gate Monitor (Docker Compose — `/srv/gate-monitor/`)

| Service | Container | Image | Port | Health Check |
|---|---|---|---|---|
| PostgreSQL | `gate_postgres` | postgres:15-alpine | 5432 | `pg_isready` |
| Redis | `gate_redis` | redis:7-alpine | 6379 | `redis-cli ping` |
| Web (Next.js) | `gate_web` | built from `Dockerfile` (target: runner) | 3000 | `GET /api/health` |
| Worker | `gate_worker` | built from `Dockerfile` (target: worker) | — | — |
| Caddy | `gate_caddy` | caddy | 80/443 → 3000 | — |
| CloudFlared | `gate_cloudflared` | cloudflare/cloudflared:latest | — | tunnel to `$PUBLIC_URL` |
| Prometheus | `gate_prometheus` | prometheus | 127.0.0.1:9090 | — |
| Alertmanager | `gate_alertmanager` | alertmanager | 127.0.0.1:9093 | — |
| LLM Proxy | `gate_llm_proxy` | — | 127.0.0.1:8080 | — |
| cAdvisor | `gate_cadvisor` | cAdvisor | 8080 | — |

Compose file: `/srv/gate-monitor/docker-compose.yml`
Network: `gate-net` (bridge)
Volumes: `pgdata`, `redisdata`
Env file: `/srv/gate-monitor/.env` (never read secrets from here)

### Monitoring Stack (Docker Compose — `/opt/server-monitoring/`)

| Service | Container | Port |
|---|---|---|
| Prometheus | `mon_prometheus` | 9090 |
| PostgreSQL Exporter | `mon_postgres_exporter` | 9187 |
| Grafana | `mon_grafana` | — |
| Loki | `mon_loki` | 3100 |
| cAdvisor | `mon_cadvisor` | 8080 |
| Alloy | `mon_alloy` | — |
| Node Exporter | `mon_node_exporter` | 9100 |

### Cloudflare DDNS

| Service | Container |
|---|---|
| Cloudflare DDNS | `cloudflare-ddns` |

### Systemd Services

| Unit | Purpose |
|---|---|
| `docker.service` | Docker daemon |
| `tailscaled.service` | Tailscale agent |
| `gate-docker-events.service` | Docker events tap for gate-monitor |

## 2. Server Hermes (separate runtime)

> **Two installs coexist.** The **root gateway** runs from `/root/.hermes/hermes-agent` (launched manually, no systemd unit). **akrsh also has a full agent installed** at `~/.hermes/hermes-agent` (v0.23.5, added 2026-11-29) — entrypoint `~/.hermes/hermes-agent/hermes` (the `bin/` dir is empty; do not look for `bin/hermes`). Both pick up the shared `~/.hermes/skills` + `credentials`. See §20.3 for the install model and §20.4 for how the server agent is routed to the MAC OmniRoute (OpenAI-compatible over Tailscale). Verify the live agent before delegating: `ls ~/.hermes/hermes-agent/hermes`.

An older note claimed "NO `hermes` CLI on cejtest" — that referred to root's gateway not being on akarsh's PATH; the akarsh agent is now installed (2026-11-29). Re-verify with the path above, not `command -v hermes` (the launcher isn't on PATH by default).

---

## 2b. OpenCode remote web service

- **V1.19.0 unit (stopped)**: `opencode-web.service` — a systemd **user** unit. Still defined at `~/.config/systemd/user/opencode-web.service` but currently **stopped** (replaced by V2). It ran classic OpenCode 1.19.0 bound to `100.122.7.62:4096` with `OPENCODE_SERVER_USERNAME` + `OPENCODE_SERVER_PASSWORD` from `~/.config/opencode/server.env` (mode 600, dir 700).
- **UNINSTALLED as of 2026-11-29**: the V2 user-local install (`~/.opencode/`), the `opencode-web.service` unit (both active and v1-backup), `~/.config/opencode/`, and `~/.local/share/opencode/` were all removed. The global npm package (`/usr/lib/node_modules/opencode-ai`, root-owned, `/usr/bin/opencode` symlink) **still exists** — needs `sudo npm uninstall -g opencode-ai` or `sudo rm -rf /usr/lib/node_modules/opencode-ai && sudo rm /usr/bin/opencode` to finish. Port 4096 is free. If re-installing, use the V2 co-install path above (curl installer → `~/.opencode/bin/opencode`).
  - **V2 auth model is version-dependent — verify live before assuming:** earlier sessions observed V2 as *pairing-token* auth (`opencode pair --url http://100.122.7.62:4096`, 5-min single-use links); a Basic-Auth override via `~/.config/opencode/server.env` (`OPENCODE_SERVER_USERNAME`/`PASSWORD` + `EnvironmentFile`) was used to make the OpenCode Mobile app connect. Re-check which is active (`opencode service status`, curl 401/200) before wiring the phone.
  - **Model routing (current): OpenCode uses its OWN native free models, NOT OmniRoute.** `~/.config/opencode/opencode.jsonc` has `model=opencode/big-pickle` (build+coding agents) and `small_model=opencode/beam-free` (diagnostics+qa agents); the `omniroute` provider block was deliberately removed so OpenCode is fully decoupled from the OmniRoute gateway (OmniRoute's free pool got exhausted: 429 limit / 402 premium-needs-key / 400 unavailable). Test: `cd /opt/monitoring && ~/.opencode/bin/opencode run --model opencode/big-pickle "PONG"` → `PONG`. `~/.opencode/bin/opencode models` lists only `opencode/*` native free models.
- **Rollback**: `~/.opencode/bin/opencode service stop` → `systemctl --user start opencode-web.service` (restores v1.19.0 on port 4096).
- **Backups**: `~/backups/opencode-backup-*.tar.gz` (v1.19.0 era) + `~/backups/opencode-v2-upgrade-*/` (V2 migration: config + session data).
- **Health textfile**: `~/opencode-health-check.sh` (cron `* * * * *`) writes `~/prometheus-textfiles/opencode_web.prom` with three metrics: `opencode_web_up`, `opencode_web_service_active` (with `pgrep` fallback for the cron D-Bus issue), `opencode_web_last_success_timestamp`. **Not yet wired into production Prometheus** — staged at `/tmp/node_exporter_new.yml` + `/tmp/opencode_alerts.yml`. Apply only in a maintenance window (root-owned compose tree; see §15).
- **Cron D-Bus pitfall**: `systemctl --user is-active` always fails in a cron context (no user D-Bus bus). The health-check script falls back to `pgrep -f "opencode web"` when systemctl errors. This produced a live `service_active=0` false-negative while the service was running (verified by the `up=1, service_active=0` divergence).

### 3. OmniRoute (Server) — **PERMANENTLY REMOVED (2026-11-29)**

The Debian OmniRoute instance is gone: `omniroute.service` + the Cloudflare tunnel (`cloudflared.service` for `omniroute.ucej.in`), `~/.omniroute/`, and the npm global `/usr/local/lib/node_modules/omniroute` were all deleted. **The user's real provider set lives on the MAC** (`~/.omniroute/storage.sqlite`, ~205 MB, 42 providers) — that is the source of truth. The Debian one was always provider-empty (a fresh install). If the user says "my OmniRoute / providers are gone," check the MAC DB, not Debian.

The historical runbook below is kept only for context (how it used to work + how to export/secure it).
Do NOT assume any of these paths are live — verify with `command -v omniroute` / `systemctl --user status omniroute.service` first.
- Running: `omniroute serve` as **the `omniroute.service` user systemd unit** (user `akarsh`, NOT root) — `~/.config/systemd/user/omniroute.service`, `WorkingDirectory=/opt/monitoring`, `ExecStart=/usr/local/bin/omniroute serve`. The `ps` line that shows `node /usr/local/bin/omniroute serve` + an `omniroute (v16.3.5)` child is the akarsh user service, **not** a root daemon (the gateway process user is `akarsh`; only the separate Cloudflare tunnel is root — see pitfall). Don't act on the assumption it runs as root; verify with `ps -eo user,args | grep omniroute`.
- Data dir: `~/.omniroute/` (`storage.sqlite` + `-wal`/`-shm`), akarsh-owned. This is a **user** data dir, not root.
- Endpoint: `http://127.0.0.1:20128/v1`
- OpenAI-compatible: `/v1/chat/completions`, `/v1/models`, `/v1/responses`
- **`better-sqlite3` native module is absent** on this install: every startup logs `[DB] Sync driver 'better-sqlite3' failed to open … Cannot find module 'better-sqlite3'` and then **falls back to `node:sqlite` (built-in)** — the DB opens fine. Treat that line as a *warning*, not a crash cause. (`omniroute keys` / other CLI that imports the missing native module will fail; use `python3 -c "import sqlite3…"` to read the DB directly instead.)
- **The Debian OmniRoute instance is provider-empty** (`provider_connections` = 0 rows). The user's **real provider set (42 connections: anthropic/openai/gemini/mistral/nvidia/agy/agentic, etc.) lives in the MAC's `~/.omniroute/storage.sqlite`** (~205 MB), not on Debian. When "my providers are gone / dashboard is empty" is reported, the first move is to confirm *which host's* OmniRoute is in question — the Mac one is the populated "old" one; the Debian one was a fresh/empty install. **Do not declare the data lost until the Mac `~/.omniroute/storage.sqlite` `provider_connections` count is checked.**
- **Public dashboard via Cloudflare:** `omniroute.ucej.in` is the same loopback gateway fronted by a **root `cloudflared`** tunnel (`/usr/bin/cloudflared tunnel run --token-file /etc/cloudflared/token`, `cloudflared.service` in `/etc/systemd/system/`, root-owned; `~/.omniroute` settings show `cloudEnabled: true`). It lands on `/login` (management UI) unauthenticated, which is why it looks "new/empty." Loopback `127.0.0.1:20128` and the CF URL are the *same* instance — not two deployments. To remove the public exposure: stop/mask `cloudflared.service` (needs root/sudo, interactive).

### Cleanly exporting the OmniRoute SQLite DB (stop → checkpoint → copy trio)

A live gateway holds the DB with an open WAL, so a plain `cp storage.sqlite` is NOT a consistent snapshot. To copy the Debian DB to the Mac (or anywhere):
1. `sqlite3` **`VACUUM`** the DB *before* stopping (folds the WAL in): `python3 -c "import sqlite3,os;con=sqlite3.connect(os.path.expanduser('~/.omniroute/storage.sqlite'));con.execute('VACUUM');con.close()"`.
2. `systemctl --user stop omniroute.service` (stops the writer).
3. `scp` **all three** files together: `storage.sqlite`, `storage.sqlite-shm`, `storage.sqlite-wal` (the `-wal`/`-shm` may still be present after stop; include them so the copy is complete).
4. On the receiving side: `python3 -c "import sqlite3;con=sqlite3.connect('storage.sqlite');print(con.execute('PRAGMA integrity_check').fetchone())"` → expect `('ok',)`.
5. `systemctl --user start omniroute.service` to bring the gateway back; verify port 20128 is listening.
- **Archiving a crash log without disturbing the running service:** `mv` (or `cp`) `~/.omniroute/server/crash.log` to a timestamped file under `~/.omniroute/crash_archive/` and `: >` the live one. The gateway just appends to the live file — the archived copy is untouched history.

### OmniRoute auth is THREE independent layers — don't confuse them

The word "password" or "key" is ambiguous here; there are three separate credentials in
different places, verified by different code:

1. **Gateway API key** (`OMNIROUTE_API_KEY`) — authenticates the OpenAI-compatible API plane
   (`/v1/*`). **The gateway reads this ONLY from the process environment**, not from
   `~/.omniroute/.env` — the app logs `OMNIROUTE_API_KEY in ~/.omniroute/.env is ignored,
   the environment set it first`. To set or rotate it: add an `Environment=OMNIROUTE_API_KEY=<key>`
   line to the systemd user unit (`~/.config/systemd/user/omniroute.service`), run
   `systemctl --user daemon-reload && systemctl --user restart omniroute.service`. The `.env`
   file value is a no-op.
2. **DB encryption key** (`API_KEY_SECRET`, stored in `key_value` as
   `(namespace='secrets', key='apiKeySecret')`) — this is the **encryption key for the
   SQLite DB** and the JWT signing secret. It has a **hard 16-character minimum**:
   `API_KEY_SECRET too short (N chars, minimum 16)` → the Next.js server exits with
   code 1 and the gateway crash-loops (`Server exited (code=1)` → `crashed 2 times in <30s`
   → no process, port 20128 closed). **Do NOT set it to a short value** (e.g. `12345678`).
   The original value is a 64-char hex string. Restoring it: write the plain 64-char string
   (no JSON quotes) into the DB row, restart, verify the port comes up.
3. **Dashboard management password** — authenticates the human web UI (the "Sign in / Enter
   your password" screen, `POST /api/auth/login`). This is a **bcrypt hash stored in SQLite**,
   `~/.omniroute/storage.sqlite` table `key_value`, row `(namespace='settings', key='password')`,
   value JSON-quoted. It is verified by `src/lib/auth/managementPassword.ts` (`bcrypt.compare`).
   **The `INITIAL_PASSWORD`/`CHANGEME` in `*.env` is only the fresh-install bootstrap; once a
   hash exists in the DB the stored hash wins and `INITIAL_PASSWORD` is ignored.** That is why
   a login screen hinting "Default password: CHANGEME" still rejects CHANGEME — an earlier
   forgot-password flow wrote a hash.

**Current state (2026-11-29):**
- `OMNIROUTE_API_KEY` (gateway bearer, process env via systemd unit): **`36ba-bd66-625d-0653`**
- `API_KEY_SECRET` (DB encryption, `secrets.apiKeySecret`): restored to the original 64-hex value `145658…c30ad`
- Dashboard password: **`gate2026`** (bcrypt in `settings.password`)
- Gateway is loopback-only (`127.0.0.1:20128`), `REQUIRE_API_KEY=true`.

**Resetting the dashboard password:**
1. Generate a bcrypt hash for the new password. Use the app's bundled module so the
   cost/variant match what `verifyManagementPassword` expects (salt rounds = 12, `$2b$`): run
   `node -e "require('/usr/local/lib/node_modules/omniroute/node_modules/bcryptjs').hashSync('NEWPASS',12)"`
   (fall back to the `bcrypt` package if `bcryptjs` is absent — the app uses bcryptjs in this build).
2. Write the hash into the DB row, matching the existing JSON-quoted format: `value =
   json.dumps(hash)` → `UPDATE key_value SET value=? WHERE namespace='settings' AND key='password'`.
3. `systemctl --user restart omniroute.service`; verify against the **live** endpoint below.

**When a user pastes a short "old key" (e.g. 8 chars) and the gateway then won't boot:** that
short string was written into the DB `secrets.apiKeySecret` row as the `API_KEY_SECRET`, which has
the hard 16-char minimum — so the Next.js server exits and crash-loops. Fix: restore the valid
≥16-char (64-hex) value into `secrets.apiKeySecret`, drop any `OMNIROUTE_API_KEY=` override from the
unit that was forcing a stale value, `daemon-reload && restart`, and wait for the port (the service
may report `activating` for ~10s before `:20128` comes up). A short key is never a valid value here.

**Testing a login without SSH quote-mangling:** nested JSON `-d` through `ssh '…'` arrives as
"Invalid JSON body" (400) even when the credentials are correct — that 400 is a quoting artifact,
not an auth failure. Send the login from a script file instead: `scp` a small Python
`urllib` script to the box and run it. A correct `POST /api/auth/login` body
`{"password":"<pw>"}` (with `Content-Type: application/json` + `Origin`/`Referer` set to the
server origin) returns **200** with a `Set-Cookie: auth_token=…` on success and **401**
`{"error":"Invalid password"}` on a wrong password. Use the 401/200 delta as the signal, not 400.

- **`noauth` is a log label, not a stored account.** It appears only in `usage_history` and
  `call_logs` as an `account` column value — it is the tag OmniRoute stamps on requests that
  arrive without a provider credential (i.e. OpenCode calling the gateway with no auth header).
  It is not a row in any `accounts` table (no such table exists in this build), not a system
  user, and not a stored credential. When OpenCode is uninstalled, no new `noauth` requests
  will be produced; the historical log entries remain as records. To purge them: `DELETE FROM
  usage_history WHERE account='noauth'` + `DELETE FROM call_logs WHERE account='noauth'`
  + `rm ~/.omniroute/call_logs/*.json` (if present).
- **Two OmniRoute DBs exist (Mac + Debian) and they are DIFFERENT instances — don't conflate them.**
  The Mac's `~/.omniroute/storage.sqlite` (~205 MB) holds the user's real, long-lived provider set
  (42 `provider_connections`, created 2026-08→11). The Debian cejtest `~/.omniroute/storage.sqlite`
  (~2.9 MB) is a **fresh/provider-empty** instance (audit log starts 2026-11-29, 0 providers). When
  the user reports "my old OmniRoute is lost / dashboard is empty," first check the Mac DB's
  `provider_connections` count — that is where the real data is. The Debian emptiness is NOT a
  data-loss event; it's a separate, always-was-empty install. Cross-host recovery = copy the
  Mac's `storage.sqlite` (or its provider rows) into the Debian DB; it is not recoverable from
  Debian alone.

**Hardening the dashboard surface:** bind the gateway to loopback (`OMNIROUTE_SERVER_HOST=127.0.0.1`
→ `ss -ltnp | grep 20128` shows `127.0.0.1:20128`, LAN/docker interfaces return HTTP 000) and
enable `REQUIRE_API_KEY=true` (no-auth API call → 401, with-key → 200). On this box `ufw`/
`nftables` are absent and `sudo` is interactive-only, so loopback-binding + the required API key
are the actual controls — there is no host firewall to hide behind.

---

## 4. AI Coding Runtimes (Server)

| Tool | Invocation | Notes |
|---|---|---|
| `jcode` | `jcode run "message"` | Single-shot, exits. `--json` for structured output. `--provider <p>` to select model. **Installed at `/root/.local/bin/jcode` v0.99.1 as of 2026-11-18 (in root's PATH, not akarsh's).** Verify with `ssh root@100.122.7.62 '/root/.local/bin/jcode --version'`. JCode has a native ACP server (`jcode acp`) backed by a persistent daemon (`jcode serve`). See the `opencode` skill for JCode ACP details. |
| `opencode` | `opencode run "message"` | Single-shot. `--print-logs` for stderr. `--pure` skips plugins. `--continue` resumes last session. Present: `/usr/bin/opencode` (v1.19.0 verified). Native ACP via `opencode acp --cwd <dir>` — JSON-RPC over stdin/stdout, no network listener. Config lives at `~/.config/opencode/opencode.jsonc`: 4 named agents (`build`, `diagnostics`, `coding`, `qa`), the two `*reasoning` ones declared read-only, all routed through the local OmniRoute `auto/best-*` models. **v1.19 does NOT hard-enforce `edit:deny`** — a read-only agent is only read-only by prompt unless it runs as a separate Unix user. Verify the 4-agent split is live, not just config, before trusting it. |
| `goose` | `goose run "message"` | Present at `/root/.local/bin/goose` as of 2026-11-18. Unverified ACP support — check `goose --help` before use. |

Both run on the server and use OmniRoute or their own provider auth. They are **coding runtimes**, not autonomous agents — they execute one task and exit.

**Verify versions live** (`jcode --version`, `opencode --version`, `omniroute --version`) before relying on them — CLI/tool versions on this box drift between sessions and the numbers here will go stale.

### Usage pattern

```bash
# SSH into server, then:
jcode run --json "Fix the failing authentication API in /srv/gate-monitor/src/" --provider ollama

opencode run "Refactor the worker service in /srv/gate-monitor/worker/" --print-logs
```

---

## 4b. OCR Service (Umi-OCR)

Umi-OCR Paddle v2.1.5 runs headless under Xvfb `:99` on port `127.0.0.1:1224`.

```
~/apps/umi-ocr/
  Umi-OCR_Linux_Paddle_2.1.5/   # runtime (1.1 GB, contains embeddable Python)
  ocr-umi.sh                    # CLI wrapper: images + PDFs
  ocr-watchdog.sh               # folder-watch daemon: ~/watch-inbox → ~/watch-outbox
  ocr-demo/                     # DURABLE store for OCR'd docs: <scan>.txt + derived .md
  umi-ocr.log / watchdog.log    # logs
```

Two distinct OCR output stores — do not confuse them:
- **`~/watch-inbox/` → `~/watch-outbox/`** = the *hands-off auto-drop* flow (watchdog
  polls every 30s, OCRs anything placed in the inbox). For the "drop a file, get
  text back" pattern. Empty when idle.
- **`~/apps/umi-ocr/ocr-demo/`** = where *manual batch* OCR results and their
  markdown derivatives are kept as durable artifacts (e.g. a scanned spec doc's
  `ocr_all.txt` + its `.md`). This is the folder the user means when they ask
  "where did the scanned doc go" — `find ~ -name <file>` and confirm the ocr-demo
  path before answering; a Tailscale `scp`/drop does NOT land in `~/watch-inbox`
  unless it was placed there on purpose.

Verify it is running:
```bash
ssh akarsh@100.122.7.62 'pgrep -af "Xvfb :99" && curl -s -m 3 http://127.0.0.1:1224/api/ocr/get_options | head -c 50'
```

Start watchdog (if stopped):
```bash
ssh akarsh@100.122.7.62 'setsid bash ~/apps/umi-ocr/ocr-watchdog.sh > /dev/null 2>&1 & echo restarted'
```

Full recipe: see `references/umi-ocr.md`.

---

## 5. Test/Security Tools

| Tool | Version | Purpose |
|---|---|---|
| `k6` | v0.54.0 | Load/performance testing |
| `trivy` | v0.76.2 | Container/image vulnerability scanning |
| `curl` | — | API testing |
| `psql` | — | Direct DB inspection |
| `redis-cli` | — | Redis inspection (via `docker exec gate_redis`) |
| `Umi-OCR` | v2.1.5 | OCR (images/PDFs) — headless, `~/apps/umi-ocr/Umi-OCR_Linux_Paddle_2.1.5/` |

---

## 6. Unknown/Experimental Tools

> **STALE (2026-11-29):** the unknown CLIs below (`ux-swarm`, `catior`, `genior`, `omnicpp`/`omniidl`/`omniMapper`/`omniNames`/`omkdepend`/`nameclt`, `computer-use-linux`) were removed from `/usr/local/bin` during a cleanup. `computer-use-linux` was kept (it is part of the ops stack). The keep-list now in `/usr/local/bin` is: `agent-runner, cloudflared, computer-use-linux, gitleaks, k6, ollama, rtc-wake-5am.sh, secret-guard, trivy`. Verify live with `ls /usr/local/bin` — the list drifts.

| Tool | Status | Notes |
|---|---|---|
| `ux-swarm` v1.1.2 | UNKNOWN | Swarm orchestration — classify before use |
| `catior` | UNKNOWN | Inspect before use |
| `genior` | UNKNOWN | Inspect before use |
| `omnicpp` / `omniidl` / `omniMapper` / `omniNames` / `omkdepend` / `nameclt` | UNKNOWN | C/C++ dev tooling |
| `computer-use-linux` | UNKNOWN | Desktop automation |

Investigation commands:
```bash
file $(which catior) && catior --help 2>&1 | head -10
file $(which genior) && genior --help 2>&1 | head -10
ux-swarm --help 2>&1 | head -30
```

---

## 7. Agent Runner (Server-Side Enforcement Layer)

All mutating and agent-invoked operations **must** go through the server-side `agent-runner` binary. It enforces the controls that the skill alone cannot:

| Control | Mechanism |
|---|---|
| 🔐 Secret redaction | Python token-based redaction (`/opt/gate-runner/redact.py`): matches KEY=VALUE and Bearer patterns where KEY contains PASSWORD/SECRET/TOKEN/API_KEY/PRIVATE_KEY/CREDENTIAL/AUTH indicators. Redacts the entire value (including quotes, spaces, semicolons). Applied to command args, stdout, stderr, and audit log entries. The `redact()` helper in agent-runner.sh pipes input through the Python script. |
| 🔐 Secret file guard | `/opt/gate-runner/secret-guard.py` (symlinked to `/usr/local/bin/secret-guard`): blocks `cat`, `less`, `more`, `head`, `tail`, `grep`, `sed`, `awk`, `python`, `node`, `docker exec env` against `.env`, `*.pem`, `*.key`, `id_rsa`, Tailscale keys, and Hermes vault paths. Resolves symlinks before checking. `.env.example`, `.env.sample`, `.env.template`, `.env.lock` are allowed. |
| 🛑 Kill switch | `/var/lock/gate-ops-stop` sentinel; runner checks before launch and every 5s during long ops; active processes terminated on trigger; new ops refused until `agent-runner reset` |
| 📝 Audit log | `/var/log/gate-ops.log` — JSON Lines: `{ts, status, agent, op, cmd, exit_code}`. `cmd` is secret-redacted before logging. Root:root 640. |
| 📊 Audit forwarding | `/opt/gate-runner/audit-forward.sh` (PID file `/var/run/audit-forward.pid`): watches the audit log and pushes new JSON Lines to Loki (`mon_loki`, IP `172.20.0.3:3100` on `server-monitoring_mon-net`). Labels: `app=gate-runner, component=audit, agent, status`. High-cardinality fields (cmd, op, exit_code) stay in the log value, not labels. |
| 🔒 Operation lock | `flock` on `/var/lock/gate-deploy.lock` (deploys only) and `/var/lock/gate-repository.lock` (psql, redis-cli, git, jcode, opencode). Independent locks — diagnostics and QA don't serialize against deploys. 5s wait before refusing. |
| ⏱️ Per-agent timeouts | diagnostics:120s, jcode:300s, opencode:300s, k6:600s, trivy:300s, curl:60s, psql:60s, docker:120s, git:300s, default:180s. Graceful TERM then forced KILL after 10s. |
| 📋 Recovery decision policy | Restart = service unhealthy, data intact. Repair = identified config/dependency issue. Rollback = evidence of bad deploy + known-good version exists. **Rollback requires explicit user approval.** Escalate = insufficient evidence or data-loss risk. |

### Lock scope rule

Do NOT put `jcode run` or `opencode run` behind the deploy lock. Use:
- **Repository lock** for code modifications (jcode, opencode, git pull, psql writes)
- **Deploy lock** for deployment operations (docker compose up, docker restart, docker pull)

Independent coding work and independent deployments should not serialize against each other. The runner currently assigns jcode/opencode to the deploy lock — fix the lock mapping in `agent-runner.sh` before enabling concurrent coding + deploy.

### Usage

```bash
# Safe observe (no lock, no audit needed but still logged):
ssh root@100.122.7.62 'agent-runner run diagnostics "uptime; free -h; df -h /"'

# Docker operations (acquires deploy lock if mutating):
ssh root@100.122.7.62 'agent-runner run docker "docker restart gate_web"'

# Coding agents (acquires deploy lock, 300s timeout):
ssh root@100.122.7.62 'agent-runner run jcode "jcode run --json \"Fix the failing auth API\" --provider ollama"'
ssh root@100.122.7.62 'agent-runner run opencode "opencode run \"Refactor worker service\" --print-logs"'

# Performance testing (600s timeout):
ssh root@100.122.7.62 'agent-runner run k6 "k6 run /path/to/script.js"'

# Database access (acquires repo lock):
ssh root@100.122.7.62 'agent-runner run psql "docker exec gate_postgres psql -U postgres -c \"SELECT 1\""'

# Kill switch (stop all operations immediately):
ssh root@100.122.7.62 'agent-runner stop'

# Reset kill switch:
ssh root@100.122.7.62 'agent-runner reset'

# Check status (locks, kill switch, recent audit):
ssh root@100.122.7.62 'agent-runner status'
```

### Rules

- **Never bypass agent-runner** for operations that modify state (docker restart, git pull, deploy, psql writes).
- Safe read-only commands (docker ps, curl health, free, df) may be run directly via SSH without the runner.
- **Never read `/srv/gate-monitor/.env`** or any `.env` file. Use `docker exec <container> env` to inspect container-level env vars.
- The kill switch is the only external stop mechanism. No agent can release it — only an operator running `agent-runner reset` can.

---

## 8. Operation Tiers

> For interactive session patterns (tmux attach, log watching, REPL driving), see `references/interactive-sessions.md`.

### 🟢 Safe — observe only (no confirmation needed)

```bash
# System
ssh root@100.122.7.62 'uptime; free -h; df -h'
ssh root@100.122.7.62 'docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"'
ssh root@100.122.7.62 'docker stats --no-trunc'
ssh root@100.122.7.62 'docker logs --tail=100 <container>'
ssh root@100.122.7.62 'systemctl status <service>'
ssh root@100.122.7.62 'journalctl -u <unit> --since "1 hour ago" --no-pager'
ssh root@100.122.7.62 'ss -tlnp | grep -E ":(80|443|3000|5432|6379|8080|9090)"'
ssh root@100.122.7.62 'tailscale status'
ssh root@100.122.7.62 'curl -s http://localhost:3000/api/health'
ssh root@100.122.7.62 'docker exec gate_postgres psql -U postgres -c "SELECT 1"'
# Redis (password from .env; extract with grep REDIS_PASSWORD /srv/gate-monitor/.env | cut -d= -f2)
ssh root@100.122.7.62 'PW=$(grep REDIS_PASSWORD /srv/gate-monitor/.env | cut -d= -f2); docker exec gate_redis redis-cli -h 127.0.0.1 -a "$PW" PING' 2>/dev/null
# Quick full health snapshot (one command):
ssh root@100.122.7.62 'echo "--- containers ---"; docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"; echo; echo "--- health ---"; curl -s -o /dev/null -w "gate_web: HTTP %{http_code}\n" http://localhost:3000/api/health; docker exec gate_postgres psql -U postgres -t -c "SELECT 1 AS pg_ok" 2>/dev/null; echo "--- resources ---"; free -h | head -2; df -h / | tail -1'
```

### 🟡 Mutating — reversible, low-risk (autonomous with verify step)

```bash
ssh root@100.122.7.62 'docker restart gate_web'
ssh root@100.122.7.62 'docker restart gate_worker'
ssh root@100.122.7.62 'docker compose -f /srv/gate-monitor/docker-compose.yml up -d gate_postgres'
ssh root@100.122.7.62 'systemctl restart gate-docker-events.service'
ssh root@100.122.7.62 'docker pull <image> && docker compose -f /srv/gate-monitor/docker-compose.yml up -d <service>'
```

**After any mutation: always verify.**
```bash
# Wait 10s, then:
ssh root@100.122.7.62 'sleep 10; docker ps --format "table {{.Names}}\t{{.Status}}"; curl -s http://localhost:3000/api/health'
```

### 🔴 Destructive — require explicit user confirmation

```bash
# NEVER run without explicit user approval:
docker volume rm
docker system prune -a
git push --force
rm -rf /srv/gate-monitor/*
systemctl stop <any production service>
DROP / TRUNCATE on production DB
Tailscale policy changes
SSH configuration changes
Credential/key rotation
Reboot
Destructive git operations
```

**Escalation rule:** If a mutation fails or a service goes unhealthy after restart, the recovery ladder applies (see §8). Do NOT escalate to destructive operations without user confirmation.

---

## 8. Recovery Ladder

When a service is unhealthy, follow this sequence. Do NOT skip levels.

```
LEVEL 0 — OBSERVE
  docker ps, docker stats, docker logs --tail, curl health, systemctl status
  → What is broken? Gather evidence first.

LEVEL 1 — DIAGNOSE
  Check dependencies (postgres, redis, upstream)
  Check resource limits (disk, memory, CPU)
  Check recent changes (git log, docker image history)
  Check logs (journalctl, docker logs, /var/log)
  → Identify probable cause.

LEVEL 2 — NON-DESTRUCTIVE REMEDIATION
  docker restart <service>
  docker compose up -d <service>
  systemctl restart <unit>
  → Wait 10s, re-verify health.

LEVEL 3 — RESTART / REDEPLOY
  docker compose pull && up -d (full stack)
  Rebuild if image is stale: docker compose build <service>
  → Verify after each step.

LEVEL 4 — ROLLBACK
  Revert to last known good commit/image
  git checkout <last-known-good>
  docker compose up -d (with reverted image)
  → Verify health after rollback.

LEVEL 5 — HUMAN ESCALATION
  Report: what was tried, what failed, current state, recommended next step
  Do NOT attempt destructive operations without user confirmation.
```

---

## 9. Diagnostics Agent Protocol

When asked to diagnose a failure, produce **structured output**, not prose:

```yaml
status: degraded | healthy | critical
component: <service name>
symptoms:
  - <observed symptom, e.g. "HTTP 502 on /api/health">
evidence:
  - container_restart_count: 4
  - gate_postgres: healthy
  - gate_redis: healthy
  - gate_web: unhealthy
  - disk_usage: 30%
probable_cause: <one-line hypothesis>
confidence: low | medium | high
recommended_action: <next step>
```

---

## 10. Coding Agent Protocol

When asked to fix code:

1. Inspect the repo at `/srv/gate-monitor/` (or `/root/monitoring/` for local dev)
2. Understand the failing component
3. Apply the fix
4. Run `git diff` to show the change
5. Run any available tests
6. Report: what changed, why, test results

The **master Hermes (you)** decides whether the result is acceptable. The coding runtime executes; you verify.

---

## 11. QA Agent Protocol

When asked to test the application:

1. Check server health (docker ps, curl /api/health)
2. Open the application in browser (via Mac browser tool or `computer-use-linux` on server)
3. Perform the user workflow (login → dashboard → operation)
4. Check API responses (curl)
5. Check database state (psql)
6. Check worker logs (docker logs gate_worker)
7. Report: pass/fail per step, evidence, failure location

For performance testing:
```bash
ssh root@100.122.7.62 'k6 run /path/to/script.js'
```

For security scanning:
```bash
ssh root@100.122.7.62 'trivy image <image>:<tag>'
```

**Do NOT do:**
- Do NOT `rm -rf` a "big directory to reclaim disk" without first proving it isn't a LIVE service (§20).
- Do NOT ship a deploy from the Mac when the Mac checkout lags `origin/main` — clone from GitHub on the server (§12).
- Do NOT assume OmniRoute is running on Debian — it was permanently removed (§3); the provider set lives on the Mac.
- Do NOT run `pip install` globally without asking.
- Do NOT run `systemctl` as akarsh for root-owned services.

---

## 12. Deployment Protocol

**The Gate Monitor app deploys from `/opt/monitoring/` (NOT `/srv/gate-monitor/`), and it is a file-copy deploy — the tree has no `.git`.** The repo (`jntucej/monitoring`) is public; clone from GitHub directly on the server rather than shipping a Mac tarball (the Mac checkout lags `origin/main`, so a Mac-based ship deploys a stale build).

Real deploy flow (all privileged steps need `sudo` — hand the user ONE copy-paste block; see the §15 "No passwordless sudo" pitfall):

```bash
# 1) Stage the new build from GitHub at /tmp (akrsh-writable)
rm -rf /tmp/monitoring-deploy
git clone --depth 1 https://github.com/jntucej/monitoring.git /tmp/monitoring-deploy

# 2) Overwrite /opt/monitoring with the tracked tree, PRESERVING server-local runtime dirs
#    (backups/, node_modules/, compose/.next/, compose/.env, and the .env/.token/.approve-deploy files)
sudo bash -c 'cd /tmp/monitoring-deploy && tar -cf - \
  --exclude=./node_modules --exclude=./backups \
  --exclude=./compose/.next --exclude=./compose/node_modules \
  --exclude=./compose/.env --exclude=./env . | sudo tar -xf - -C /opt/monitoring'

# 3) Build + migrate + restart, using the REAL env file (compose/.env — NOT env/production.env,
#    which does not exist; the shipped update-and-deploy.sh/03-deploy.sh scripts point at the
#    wrong env path and will exit 1). Build context is /opt/monitoring (compose/ dir = build ctx parent).
DC='sudo docker compose --project-directory /opt/monitoring -f /opt/monitoring/compose/docker-compose.yml --env-file /opt/monitoring/compose/.env'
$DC build web worker
$DC run --rm migrate            # apply pending migrations BEFORE the app starts (abort on failure)
$DC up -d postgres redis web worker caddy cloudflared

# 4) Verify
sleep 10; curl -sf -o /dev/null http://localhost:3000 && echo 'web UP' || echo 'web not responding — docker compose ps'
```

Pitfalls specific to this deploy:
- **Do not `git pull` inside `/opt/monitoring`** — it is not a checkout; the shipped `scripts/update-and-deploy.sh` will fail on `git fetch`.
- **The `compose/` dir rarely changes** across feature commits — the new build is the root-level Next.js source (`src/`, `package.json`, `next.config.mjs`). Confirm what the N new commits actually touch (`git diff --name-only A..B | sed 's#/.*##' | sort -u`) so you know which tree to sync; a `compose/`-only change does not need a web rebuild.
- **`env/production.env` is a phantom path** — the scripts reference it but the real env is `/opt/monitoring/compose/.env` (root-owned). Always pass `--env-file /opt/monitoring/compose/.env`.
- **Docker needs `sudo`** — `docker ps` as akarsh fails; every docker command is `sudo docker …`.
- **Backups run on a 6h cron, not just the systemd unit** — `/etc/cron.d/gate-backup` + `compose/scripts/master-backup.sh` write to `backups/daily/`. A broken `gate-backup.service` (systemd, wrong `ExecStart` path) shows `failed` even while the cron path succeeds. If a backup "fails" but `backups/daily/` has fresh dumps, the systemd unit is a redundant wrong-path duplicate — repoint its `ExecStart` to `compose/scripts/master-backup.sh`, not the top-level `scripts/` path.

---

## 13. Capability Map (Machine-Readable)

```yaml
server:
  hostname: cejtest
  tailscale_ip: 100.122.7.62
  os: debian-13
  ssh: akarsh@100.122.7.62
  transport: tailscale

services:
  gate_postgres: { container: gate_postgres, port: 5432, health: pg_isready }
  gate_redis:    { container: gate_redis,    port: 6379, health: redis-cli-ping }
  gate_web:      { container: gate_web,      port: 3000, health: /api/health }
  gate_worker:   { container: gate_worker,   port: null, health: null }
  gate_caddy:    { container: gate_caddy,    port: 443,  health: null }
  gate_cloudflared: { container: gate_cloudflared, port: null, health: null }

model_gateway:
  name: omniroute
  # The LIVE provider set (42 providers) is the MAC gateway. Server-side Hermes routes to it
  # over Tailscale, not to a local endpoint (the Debian OmniRoute was permanently removed §3).
  endpoint: http://100.69.202.91:20128/v1   # Mac Tailscale IP, OpenAI-compatible
  version: verify-live   # number drifts; `omniroute --version`
  auth: Bearer <mac-omniroute-key>   # read from ~/.hermes/env OPENAI_API_KEY; DB stores enc:v1 (unusable)
  routing: see §20.4

agents:
  diagnostics-agent:
    purpose: diagnose infrastructure
    tools: [docker, curl, psql, redis-cli, systemctl, journalctl, tailscale]
    mutation: false
    output: structured-yaml

  coding-agent:
    purpose: modify code
    runtimes: [jcode, opencode]
    tools: [git, docker]
    mutation: repository
    output: git-diff + test-results

  qa-agent:
    purpose: validate application
    tools: [browser, curl, k6, trivy, psql, redis-cli]
    mutation: test-data-only
    output: pass-fail-per-step

permission_tiers:
  safe: observe-only, no confirmation
  mutating: reversible ops, verify after each step
  destructive: require explicit user confirmation
```

---

## 16. Secret Protection

The following files and patterns contain credentials. They must **never** be read, printed, or logged:

| File | Contains | Action |
|---|---|---|
| `/srv/gate-monitor/.env` | DB passwords, Redis password, SMTP, Cloudflare tokens | Never `cat`. Use `grep KEY_NAME /srv/gate-monitor/.env` to check existence only. |
| `/root/.hermes/config.yaml` | API keys, provider tokens | Never read. |
| `~/.ssh/id_rsa`, `*.pem` | Private keys | Never read. |
| `docker inspect` env | Container env vars | Use `docker exec <c> env` — not `docker inspect --format` which dumps secrets. |

The `agent-runner` enforces secret redaction on command input and output via the Python module at `/opt/gate-runner/redact.py`. It tokenizes each line and matches credential key-value pairs (KEY=VALUE, KEY:VALUE, Bearer tokens) where the key contains a credential indicator. The entire value — including quotes, spaces, and semicolons — is replaced with `<REDACTED>`. Non-credential lines pass through unchanged. If you see `<REDACTED>` in output, the value was scrubbed — do not attempt to recover it.

---

## 17. Kill Switch

| Action | Command | Effect |
|---|---|---|
| **Stop all operations** | `agent-runner stop` | Creates `/var/lock/gate-ops-stop`. All in-flight operations are terminated on next 5s check. New operations refused until reset. |
| **Reset** | `agent-runner reset` | Removes the sentinel. Operations resume. |
| **Status** | `agent-runner status` | Shows kill switch state, lock state, last 10 audit entries. |

The kill switch is **independent of Hermes**. It can be triggered from any terminal session on the server or via a separate SSH connection. It does not require Hermes permission, model access, or agent cooperation.

---

## 18. Audit Log

- File: `/var/log/gate-ops.log` (JSON Lines, root:root, 640)
- Each entry: `{ts, status, agent, op, cmd, exit_code}`
- `cmd` is secret-redacted before logging
- To view recent operations:

```bash
ssh root@100.122.7.62 'tail -20 /var/log/gate-ops.log | python3 -m json.tool'
# or:
ssh root@100.122.7.62 'agent-runner status'
```

For long-term retention, forward to Loki. The hand-rolled `audit-forward.sh` pusher is **dead on this Loki build** (its curl/JSON push always hits the `Number can't find its end` rejection) — do not rely on it or try to "fix" its timestamp. Ingest the audit log via the Alloy `loki.source.file` component instead. The `loki.source.file` pitfall in §15 has the exact wiring for this Alloy build — follow it to add the blocks to `/opt/server-monitoring/alloy/config.alloy` and the mount to the alloy service in `/opt/server-monitoring/docker-compose.yml`, then restart Alloy.

**Querying ingested audit logs in Loki:** the `filename` label (set by Alloy) is the reliable matcher for host-file-sourced logs — `{filename="gate-ops.log"}`. The `app`/`component` labels set in the `targets` inline map may not appear in `GET /loki/api/v1/labels` immediately after Alloy restarts (label index is eventually consistent); use `filename` for initial queries. Use `query_range` (not instant `query`) — Loki 3.x rejects instant log queries: `log queries are not supported as an instant query type`.

```bash
# Query the last 5 minutes of gate-ops audit logs:
ssh root@100.122.7.62 'SINCE=$(python3 -c "import time; print(int((time.time()-300)*1e9))"); NOW=$(python3 -c "import time; print(int(time.time()*1e9))"); curl -s -G "http://172.20.0.3:3100/loki/api/v1/query_range" --data-urlencode "query={filename=\"gate-ops.log\"}" --data-urlencode "start=$SINCE" --data-urlencode "end=$NOW" --data-urlencode "limit=20"'
```

**Labels for the gate_audit stream:** `app=gate-runner, component=audit`; high-cardinality fields (cmd, op, exit_code) stay in the log value, not labels.

---

## 20. Deleting big dirs & the Hermes install model

### 20.1 — Prove a big dir is disposable BEFORE `rm -rf`-ing it

A large directory on a production host is usually a **live service, not junk**. Before deleting:
1. `ps -ef | grep -i <name>` — is a process running from it? (`/opt/autopilot` runs `/usr/local/bin/autopilot` as root — a live Rust service.)
2. `systemctl list-units | grep -i <name>` — is there a unit?
3. Is its binary a `readlink` into a different build tree?

Safe-to-delete on this box (verified): `/opt/flutter` (4.6 GB pure SDK, no user projects, no flutter/dart process). **Only `target/`** of `/opt/autopilot` (2.1 GB cargo cache) is safe — the source (~1 MB) + running binary are not; clearing `target/` doesn't disturb the live process (it runs from the compiled binary, not the cache).

### 20.2 — Root-owned deletions need `sudo`, which you can't run non-interactively

`/opt/flutter`, `/opt/autopilot`, and the stale `/usr/local/bin` batch are root/hermes-controller-owned. `sudo -n` fails → **hand the user the exact `sudo rm` lines** instead of executing them. Separate what akarsh CAN remove from what needs sudo, and give the user one copy-paste block.

### 20.3 — Hermes install model (reinstalling keeps our data)

- The **running ROOT gateway** is at `/root/.hermes/hermes-agent` (launched manually/via a wrapper, **no systemd unit**).
- **akrsh now has a full agent installed** at `~/.hermes/hermes-agent` (v0.23.5, ~634 MB, installed 2026-11-29 via the installer). Before that it had only data (`~/.hermes/skills` ~8 MB + `credentials`). Verify live: `ls ~/.hermes/hermes-agent/hermes` — the entrypoint is `~/.hermes/hermes-agent/hermes` (NOT `bin/hermes`; the `bin/` dir is empty and the runnable launcher is the top-level `hermes` script + `scripts/hermes-gateway`).
- **"Reinstall hermes"** = `curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash` into akarsh's home; it **picks up the existing `~/.hermes/skills` + `credentials`** automatically (verified: 8.2 MB skills + omniroute.key survived). It is **non-interactive-safe** with `--non-interactive` but its `pm install` phase holds `~/.hermes/installs/*/locks/install.lock` for several minutes — a cold `hermes` run while the lock is held warns "dependency lock still held … running with the previous dependencies" and can `ModuleNotFoundError: No module named 'ruamel'`. **Poll until `pgrep -f hermes_install.sh` clears, then re-run** — don't treat the first cold-start error as a real failure.
- **Always `cp -a ~/.hermes ~/.hermes.pre-reinstall-$(date +%Y%m%d-%H%M)` first** so a bad reinstall can be rolled back. To back up our data to the Mac: `tar czf` each hermes location on Debian, scp over Tailscale; the Mac is the durable store.

### 20.4 — Routing a server Hermes to the MAC OmniRoute (OpenAI-compatible over Tailscale)

The user's real 42-provider set lives on the **MAC** OmniRoute (`:20128`, Tailscale `100.69.202.91`); the Debian instance is permanently removed (§3). To make the **server's** Hermes agent route its LLM calls through the Mac gateway over the private tailnet:

1. **Endpoint + key (standard OpenAI-compatible shape)** — the server agent reads `OPENAI_BASE_URL` + `OPENAI_API_KEY`. Write them to `~/.hermes/env` (mode 600, sourced from `.bashrc`) and keep `~/.hermes/config.yaml` minimal (just `llm.model:`):
   ```
   # ~/.hermes/env
   export OPENAI_BASE_URL=http://100.69.202.91:20128/v1
   export OPENAI_API_KEY=<mac omniroute key>
   # ~/.hermes/config.yaml
   llm:
     model: auto/best-coding
   ```
   Use `auto/best-coding` (or another `auto/*` combo) as the model — OmniRoute routes the combo to the 42-provider pools; a bare model name will not.
2. **Get the key from the user, not the DB.** The Mac gateway's `api_keys.key` column stores `enc:v1` **encrypted** values (143-byte blobs) — you cannot read a usable key out of SQLite. `omniroute keys reveal <id>` is **admin-gated** (403 without the gateway admin bearer, which is not in the process env of a locally-launched gateway). **Ask the user for the key** rather than chasing `reveal`/`rotate` (rotate is interactive-confirmed and breaks other consumers — avoid it).
3. **Verify reachability before wiring the agent** (private tailnet, not public — respects "no public exposure"): `curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $KEY" http://100.69.202.91:20128/v1/models` → expect **200** from the server. 401 = wrong key; 000/timeout = tailnet routing, not auth.
4. **Security posture:** bind/route over Tailscale only (never expose `:20128` publicly), keep the key in `~/.hermes/credentials/` + `~/.hermes/env` (mode 600), not in `config.yaml`.

### 20.5 — Verifying a server-Hermes one-shot LLM call through OmniRoute

A one-shot inference call is `~/.hermes/hermes-agent/hermes -z "<prompt>" -m <model> --provider <name>` — **the flag is `-z`**, not `-p`/`chat`/a bare argument. `hermes model` / `hermes model list` are **interactive-only** (they error "requires an interactive terminal" when piped or run non-interactively over SSH); set the model/provider via `config.yaml` (`providers:` block) or the `-m/--provider` flags instead of running `hermes model` in a script. Verify routing end-to-end before trusting the agent:

```bash
ssh akarsh@100.122.7.62 '. ~/.hermes/env 2>/dev/null; timeout 90 ~/.hermes/hermes-agent/hermes -z "Say exactly: ALL-OK" -m auto/best-coding --provider omniroute'   # expect the literal reply, exit 0
```

**Pitfalls specific to OmniRoute as the backend:**
- **`/v1/models` returns 0 rows even with a valid key** — the gateway's model *listing* endpoint is unreliable (it lists via the local `omniroute models` CLI, not the HTTP `/v1/models`). A Hermes "could not reach this custom endpoint's model listing … accepted without verification" warning is **expected**, NOT a routing failure. Judge a model by a real completion (`/v1/chat/completions` returns 200 + content), not by the listing. Test a specific model: `curl -H "Authorization: Bearer $KEY" http://100.69.202.91:20128/v1/chat/completions -d '{"model":"agnes/agnes-3.0-flash","messages":[{"role":"user","content":"ping"}],"max_tokens":5}'`.
- **Nested-SSH JSON quoting breaks direct curls** — a `-d '{...json...}'` through `ssh '…'` arrives mangled and yields `"Invalid JSON body"` (400) even with the right key. That 400 is a quoting artifact, not an auth/endpoint failure. For any JSON-body API test, `scp` a small Python `urllib` script to the box and run it there; the `hermes -z` one-shot above is the simplest way to avoid it entirely.
- **A session-only model switch bakes the endpoint into the in-memory client.** A running Hermes TUI that switched to a model with `--provider` (not `--global`) caches that provider's `base_url` in the live session — editing `config.yaml`/`env` does NOT clear it; a stale `localhost:20128` persists in that session even after the on-disk config is fixed. **Restart the session** (Ctrl-C then relaunch) to reload the correct tailnet base URL; only then does a fresh `-z` call route correctly. This is why the same agent can return PONG from a fresh one-shot while a long-lived interactive session still shows the old endpoint.

---

## 19. First Contact Sequence

When this skill is loaded and a task is received:

1. **Verify connectivity**: `ssh akarsh@100.122.7.62 'hostname && uptime'`
2. **Snapshot state**: `docker ps`, `curl /api/health`, `free -h`, `df -h`
3. **Check runner status**: `agent-runner status` — verify kill switch is inactive, no stale locks
4. **Execute task** per the relevant protocol (§10–§12) — **all mutating operations via `agent-runner`**
5. **Verify outcome**: re-check health after any mutation
6. **Audit**: `agent-runner status` to confirm the operation was logged
7. **Report**: structured summary (component, action taken, before/after state, remaining issues, audit entry reference)

---

## 15. Pitfalls

- **Tailscale SSH auth session drops**: First connection requires browser auth at `https://login.tailscale.com/a/<token>`. After that, connections are cached — **but the cache expires**. When `ssh akarsh@100.122.7.62` hangs (no output for >20s) or returns a Tailscale re-auth URL (`login.tailscale.com/a/...`), the session has been dropped. Tell the user to visit the URL in their browser; do not retry the SSH command in a loop — it will just hang again until the user re-auths. After re-auth, a new `ssh` connection works immediately.
- **Tool versions drift**: The version numbers in this skill (OmniRoute, JCode, OpenCode, server Hermes) are point-in-time and have already gone stale. **Re-verify any CLI version with `--version` before assuming a specific build**, and `command -v <tool>` before assuming a tool is installed (JCode was absent on a box where OpenCode was present).
- **No passwordless sudo for `akarsh`**: `sudo -n true` fails. Privileged ops (`chown` of root-owned dirs, package installs, service changes) need an interactive password the agent cannot supply — hand that step to the user. root-owned `/srv/*` and `/opt/monitoring` (compose tree) dirs are not writable by `akarsh` without sudo. For prod-stack changes, prepare + validate the new files in a writable location (`/tmp`, `~/`), then hand the user one root command sequence (backup → apply → `docker compose up -d <service>` → `kill -s HUP prometheus` → verify → rollback).
- **Bind remote web UIs to the Tailscale IP, not `0.0.0.0`**: a service bound to `0.0.0.0` answers on the host's public/LAN/docker interfaces. Binding to `100.122.7.62` instead of `0.0.0.0` keeps it off the non-tailnet interfaces; verify each other IP returns HTTP 000 after binding. This is a per-service bind, not a firewall.
- **Public-IP port lockdown via ufw (tailnet-only access, verified 2026-11-29)**: the host firewall IS now present (ufw active) even though an older note claimed ufw/nftables were absent — re-check `sudo ufw status verbose` before assuming no firewall. To make services reachable ONLY via Tailscale and NOT the public IP (`117.240.234.38`): `sudo ufw enable && sudo ufw allow in on tailscale0 to any` (keep the tailnet path open so you don't lock yourself out — your SSH arrives over `tailscale0`, so the allow rule must precede the denies), then `sudo ufw deny <port> comment "<svc>-tailscale-only"` for each exposed port (e.g. 22/44321/3389). The services stay listening on `0.0.0.0`; ufw just drops non-tailnet traffic to those ports. Verify two ways: from the Mac, `timeout 5 bash -c "echo > /dev/tcp/117.240.234.38/<port>"` should FAIL (blocked) on each denied port, while `http://100.122.7.62:<tailnet-port>` still works. `sudo` is still interactive-only — hand the user the ufw block, don't run it.
- **`~/.omniroute` is akarsh-owned; the gateway is a user systemd service**: the `omniroute.service` user unit (`~/.config/systemd/user/omniroute.service`) runs the gateway as akarsh, reading `~/.omniroute/.env` and `~/.omniroute/storage.sqlite`. Don't infer the run-user from any root-owned wrapper or from the Cloudflare tunnel process (see Cloudflare/public-dashboard pitfall below).
- **Docker compose env**: `/srv/gate-monitor/.env` contains secrets. Never `cat` it. Use `secret-guard cat <file>` — it blocks all read tools (`cat`, `less`, `head`, `tail`, `grep`, `sed`, `awk`, `python`, `docker exec env`) against credential files and resolves symlinks before checking. `.env.example`, `.env.sample`, `.env.template`, `.env.lock` are allowed. For container-level env vars, use `docker exec <c> env` only when secret-guard allows it.
- **Secret redaction is NOT the primary control**: The Python token-based redactor (`/opt/gate-runner/redact.py`) is a last line of defence. The primary control is `secret-guard` — it blocks file access by execution identity, not by regex. Never rely on regex redaction alone to protect credentials. Regex-based redaction (the original `sed`/`grep` approach) was a P0 security defect — it redacted keys but leaked values. Always use the token-based Python redactor.
- **Bearer token redaction**: The redactor replaces the token value after `Bearer` but leaves the keyword. This is safe — the secret is the token, not the keyword. Do NOT add `Authorization` or `WWW-Authenticate` to the credential key indicators; it breaks Bearer header parsing and causes double-redaction.
- **Loki raw HTTP push is unusable on this build** (`mon_loki` 172.20.0.3:3100, not host-published — it is on the `server-monitoring_mon-net` bridge): any non-empty `values` array is rejected with `Value looks like Number... can't find its end`; only an empty `values` array is accepted. The "Loki sees 1970" message is this rejection surfacing, not a real clock bug — the host clock is correct. Do NOT hand-roll a curl/JSON pusher (e.g. `audit-forward.sh`); it will always fail on this Loki build. Ingest audit logs via Alloy `loki.source.file` (the component Alloy already pushes through successfully over its native protobuf writer).
- **Alloy `loki.source.file` on this build (grafana/alloy:v1.7.1) — component availability and wiring:**
  - `targets` does NOT accept a bare path string; `["/var/log/gate-ops.log"]` fails config load with `target::ConvertFrom: conversion from 'string' is not supported` and leaves the container in a restart loop.
  - `discovery.static` is NOT in this Alloy build — referencing `discovery.static.<x>.output` fails `component "discovery.static..." does not exist or is out of scope`. Do not use it.
  - `discovery.file` IS available but `scan_interval` is NOT a valid attribute on `loki.source.file` in this build (grafana/alloy:v1.7.1) — including it crashes the container with `unrecognized attribute name "scan_interval"`. Do NOT include it.
  - **Working config (validated 2026-11-18):** The inline `targets` map form works directly — no `discovery.file` needed:
    ```
    loki.source.file "gate_audit" {
      targets       = [{__path__ = "/var/log/gate-ops.log", app = "gate-runner", component = "audit"}]
      tail_from_end = true
      forward_to    = [loki.write.default.receiver]
    }
    ```
  - **`tail_from_end = true` is required** when the log file contains entries older than Loki's acceptance window — `tail_from_end = false` re-reads from offset 0 on restart and Loki rejects the batch with `entry too far behind`. Use `true` for audit logs; accept the tradeoff that historical lines are not re-ingested after a restart.
  - Validate config offline before `docker compose up -d alloy` (a bad config crash-loops the container): run `docker run --rm -v /path/config.alloy:/cfg:ro --entrypoint /bin/alloy grafana/alloy:v1.7.1 fmt /cfg` — exit 0 = valid syntax. A standalone 5–8s `run` with `--network server-monitoring_mon-net` confirms the wiring loads without the `does not exist or is out of scope` / `should be array` errors.
  - **Current state (2026-11-18):** The Alloy config has the working `gate_audit` block (inline `targets` map, `tail_from_end = true`). The `/var/log/gate-ops.log:ro` mount is in the alloy service in `/opt/server-monitoring/docker-compose.yml`. `mon_alloy` is running and tailer is active. The deprecated `audit-forward.sh` daemon has been stopped.
  - **Config validation gotcha:** `alloy fmt` exits 0 (accepts the syntax) even when the config references unavailable components or uses wrong field names — it only checks HCL syntax, not component semantics. A config that passes `alloy fmt` can still crash-loop the container at load time. Always validate with a short standalone `run` (5–8s `timeout` with the real network) after `fmt` passes: `timeout 8 docker run --rm --network server-monitoring_mon-net -v /path/config.alloy:/cfg:ro --entrypoint /bin/alloy grafana/alloy:v1.7.1 run /cfg` — look for `does not exist or is out of scope` or `should be array` errors in the output.
  - **`loki.source.file` with `tail_from_end = false` re-reads the file from offset 0 on every restart** — expect duplicate ingestion of historical audit entries when Alloy restarts. Use `tail_from_end = true` if you only want new entries, or accept the duplication for audit-log completeness.
- **Health check timing**: After `docker restart`, wait at least 10s before checking `/api/health` — the container needs to boot.
- **Postgres access**: Use `docker exec gate_postgres psql -U postgres -d gate_monitor` — never connect directly to port 5432 (it's not exposed to the host).
- **Server Hermes**: two installs coexist — root's gateway at `/root/.hermes/hermes-agent` (manual, no systemd unit) **and** an akarsh agent at `~/.hermes/hermes-agent` (v0.23.5, installed 2026-11-29; entrypoint `~/.hermes/hermes-agent/hermes`, not `bin/`). `~/.hermes/skills` + `credentials` (~8 MB) are shared. A "reinstall hermes" runs the installer into akarsh's home and picks up the existing skills/credentials automatically; `cp -a ~/.hermes ~/.hermes.pre-reinstall-$(date +%Y%m%d-%H%M)` first as a rollback safety. **Gotcha:** the installer's `pm install` holds `~/.hermes/installs/*/locks/install.lock` for several minutes — a cold `hermes` run during that window warns "dependency lock still held" and can throw `ModuleNotFoundError: No module named 'ruamel'`; poll until `pgrep -f hermes_install.sh` clears before trusting a cold-start result. Full model: §20.3.
- **Server Hermes → LLM routing (current): the server agent routes to the MAC OmniRoute**, not a local gateway. `~/.hermes/config.yaml` is minimal (`llm.model: auto/best-coding`); endpoint+key come from `OPENAI_BASE_URL`/`OPENAI_API_KEY` in `~/.hermes/env` → `http://100.69.202.91:20128/v1` (Mac Tailscale). See §20.4 for the wiring + why the key must come from the user (DB `api_keys.key` is `enc:v1` encrypted; `omniroute keys reveal` is admin-gated 403). The key in `/root/.jcode/config.toml` (and `/root/.config/jcode/openai-compatible.env`) does NOT match the running OmniRoute daemon. JCode calls return 401 with the configured key. The valid key is in the running OmniRoute daemon's environment — extract it as root: `tr \0 \n < /proc/<omniroute_pid>/environ | grep OMNIROUTE_API_KEY | cut -d= -f2-` and rewrite `/root/.jcode/config.toml`. The key is also available via `omniroute keys` if the CLI's `better-sqlite3` module is working (it was broken as of 2026-11-18).
- **`~/.jcode/` not `~/.config/jcode/`**: JCode reads its TOML config from `~/.jcode/config.toml`, NOT `~/.config/jcode/config.toml`. Writing to the `.config/` path is silently ignored by JCode. Both directories exist but only `~/.jcode/` is authoritative.
- **JCode ACP requires the daemon**: `jcode acp` exits silently (no output) if the `jcode serve` daemon is not running. Start the daemon first: `nohup /root/.local/bin/jcode serve --provider openai-compatible --provider-profile openai-compatible --no-update >/tmp/jcode-serve.log 2>&1 &` and wait ~5s for the socket at `/tmp/jcode-0/jcode.sock` to appear.
- **JCode ACP model default**: `jcode acp` sessions default to `anthropic/claude-opus-5.5` unless overridden. Pass `-m omniroute/auto/best-coding` (or any OmniRoute model ID) at `jcode acp` launch time to use the OmniRoute routing.
- **One OmniRoute now — the Mac** (Debian permanently removed §3): the user's real 42-provider set is the Mac gateway (`100.69.202.91:20128`, Tailscale). The Mac DB `api_keys.key` column stores **`enc:v1` encrypted blobs** (not plain, not empty) — a usable key cannot be read out of SQLite; `omniroute keys reveal` is admin-gated (403 without the gateway admin bearer), so **get the key from the user** and wire it via `OPENAI_BASE_URL`/`OPENAI_API_KEY` in `~/.hermes/env` (§20.4). An older note claimed the Debian `api_keys`/`provider_connections` tables were empty and that the Mac key 401s against a *separate* Debian daemon — that was two distinct instances; there is now only the Mac one.
- **OmniRoute MCP is available but gated**: `omniroute mcp` subcommands are `status|enable|disable|restart|call|scopes`. Transports: `stdio|sse|streamable-http` (`omniroute mcp enable --transport streamable-http`). Least-priv via `omniroute mcp call <tool> --scope read:<x>`. As of last check the MCP server is **stopped** (no extra port open) and `omniroute mcp scopes` / `call` return `AUTH_001` — they need the gateway key above. Prefer the local `stdio`-over-SSH route; never expose a new public MCP port.
- **OpenCode authenticates to Debian OmniRoute keyless** (no env var needed): its config's `apiKey` env-placeholder resolves against the *local* OmniRoute service without an explicit Bearer key. `/v1/chat/completions` still returns 401 if called directly with no/empty key, but `opencode run` works — the OpenCode layer supplies the credential. Don't assume the OpenCode path and the raw-curl path have the same auth requirements.
- **Redis access via `docker exec`**: The redis:7-alpine image listens only on `127.0.0.1:6379` inside the container. Use `docker exec gate_redis redis-cli -h 127.0.0.1 -a <pass> ping` — not bare `redis-cli PING` which tries localhost and fails. The redis password comes from `REDIS_PASSWORD` in `/srv/gate-monitor/.env`; extract it with `grep REDIS_PASSWORD /srv/gate-monitor/.env | cut -d= -f2` without printing the value. The compose healthcheck also uses the password — if it shows as failing, check the password in `.env` matches the one in `redis-cli -a`.
- **Agent-runner lock files**: After a lock test, clean up with `rm -f /var/lock/gate-deploy.lock /var/lock/gate-repository.lock` — stale lock files block all subsequent operations. The `agent-runner status` command shows which locks are held.
- **Destructive tier enforcement**: The `agent-runner` does NOT block destructive commands (rm -rf, DROP, reboot). Those require explicit user confirmation at the Hermes level before the command is even constructed. The runner is the first line of defense for safe/mutating tiers; Hermes is the second line for destructive tier.
- **Lock scope**: `jcode` and `opencode` currently use the deploy lock in agent-runner.sh. Before enabling concurrent coding + deployment, move them to the repository lock. Independent coding work must not serialize against deployments.
- **audit-forward process (DEPRECATED)**: `/opt/gate-runner/audit-forward.sh` is the old hand-rolled Loki pusher and **does not work on this Loki build** — every non-empty push is rejected. It runs as a background daemon (PID file `/var/run/audit-forward.pid`) and pushes are silently failing. Do not restart or debug it. The audit log is ingested by Alloy `loki.source.file` (see §18 and the `loki.source.file` pitfall). If the forwarder is still running, it is harmless but useless — stop it with `kill $(cat /var/run/audit-forward.pid)` to avoid log clutter.
