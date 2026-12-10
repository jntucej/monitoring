---
name: opencode
description: "Delegate coding to OpenCode CLI (features, PR review)."
version: 1.2.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [Coding-Agent, OpenCode, Autonomous, Refactoring, Code-Review]
    related_skills: [claude-code, codex, hermes-agent]
---

# OpenCode CLI

Use [OpenCode](https://opencode.ai) as an autonomous coding worker orchestrated by Hermes terminal/process tools. OpenCode is a provider-agnostic, open-source AI coding agent with a TUI and CLI.

## When to Use

- User explicitly asks to use OpenCode
- You want an external coding agent to implement/refactor/review code
- You need long-running coding sessions with progress checks
- You want parallel task execution in isolated workdirs/worktrees

## Prerequisites

- OpenCode installed: `npm i -g opencode-ai@latest` or `brew install anomalyco/tap/opencode`
- A model provider configured. Two paths: (a) `opencode auth login` / provider env vars (verify with `opencode auth list`), **or** (b) a custom OpenAI-compatible provider block in `~/.config/opencode/opencode.jsonc` (see the OmniRoute section) that authenticates via an env var like `OMNIROUTE_API_KEY` — on this path `opencode auth list` shows **0 credentials** and that is expected, not an error.
- Git repository for code tasks (recommended)
- `pty=true` for interactive TUI sessions

## JCode as Alternative Coding Executor

On Debian cejtest, `jcode` (v0.99.1, at `/root/.local/bin/jcode`) is the primary coding executor. JCode is a Rust binary that uses Claude Max / ChatGPT Pro subscriptions or any OpenAI-compatible endpoint. It ships a native ACP server (`jcode acp`) backed by a persistent daemon (`jcode serve`).

### JCode ACP

```
# Start the daemon (as root on cejtest):
nohup /root/.local/bin/jcode serve \
  --provider openai-compatible \
  --provider-profile openai-compatible \
  --no-update >/tmp/jcode-serve.log 2>&1 &
disown

# ACP handshake (JSON-RPC over stdin/stdout):
#   {"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}
#   → {"result":{"protocolVersion":1,"agentInfo":{"name":"jcode","version":"0.99.1"}}}
#   {"jsonrpc":"2.0","id":2,"method":"session/new","params":{"cwd":"/tmp"}}
#   → {"result":{"sessionId":"session_otter_..."}}
#   {"jsonrpc":"2.0","method":"session/prompt","params":{"sessionId":"...","prompt":[{"type":"text","text":"..."}]}}
```

**Key facts:**
- `jcode acp` connects to the running daemon via `/tmp/jcode-0/jcode.sock` — the daemon **must be running** before `jcode acp` produces output. If the socket doesn't exist, `jcode acp` exits silently.
- Model override: pass `-m <model>` at `jcode acp` launch time (e.g. `-m omniroute/auto/best-coding`). The session defaults to `anthropic/claude-opus-5.5` unless overridden.
- JCode config lives at `~/.jcode/config.toml` (NOT `~/.config/jcode/` — that's the wrong path and JCode won't read it). The `[providers.openai-compatible]` section must contain `base_url`, `api_key`, and `model`.

### JCode Headless (One-Shot)

```
terminal(command="jcode run -p openai-compatible -m omniroute/auto/best-coding \
  --provider-profile openai-compatible 'Fix the auth module'", workdir="/path/to/repo")
```

### JCode OmniRoute Provider Config

```toml
# /root/.jcode/config.toml
[providers.openai-compatible]
base_url = "http://localhost:20128/v1"
api_key = "<OMNIROUTE_API_KEY>"   # the key must match the running OmniRoute service
model = "auto/best-coding"
```

**Credential boundary (do NOT export the root gateway key):** The OmniRoute daemon's gateway key lives only in the root daemon's environment and is privileged. A JCode 401 means its `config.toml` key is stale or belongs to a *different* OmniRoute instance — do **not** fix it by copying the root gateway key to a user-readable file (that is privilege escalation and multiplies secret copy sites). Instead mint a **scoped, revocable read token** and point JCode at that:

```
# one-time root operation, on the Mac (Tailscale):
ssh root@<host> "omniroute tokens create --name jcode-infer --scope read"
# install the printed token into /root/.jcode/config.toml (api_key), restart `jcode serve`
```

Scopes are `admin > write > read`; `read` = list/inspect/inference only. Revoke a leaked token with `omniroute tokens revoke <prefix>` without touching the gateway key. See `omniroute tokens scopes` / `omniroute tokens create --help`. Use a **separate** token per consumer (MCP gets its own `read` token, not JCode's) for independent revocation.

## Binary Resolution (Important)

Shell environments may resolve different OpenCode binaries. If behavior differs between your terminal and Hermes, check:

```
terminal(command="which -a opencode")
terminal(command="opencode --version")
```

If needed, pin an explicit binary path:

```
terminal(command="$HOME/.opencode/bin/opencode run '...'", workdir="~/project", pty=true)
```

## ACP Mode (Agent Client Protocol)

OpenCode ships a native ACP server via `opencode acp` — JSON-RPC over stdin/stdout, no network listener. This is the transport for remote-orchestrated sessions (e.g., over an SSH stdio pipe from a Mac-side bridge).

```
# Launch the ACP server (exits when stdin closes):
ssh akarsh@<host> 'opencode acp --cwd /path/to/repo'

# The parent process (Mac bridge) speaks JSON-RPC to it over the SSH stdio channel.
# Validated protocol (OpenCode v1.19.0) — each is one newline-delimited JSON-RPC frame:
#   {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":1,"capabilities":{},"clientInfo":{"name":"x","version":"1"},"mcpServers":[]}}
#   {"jsonrpc":"2.0","id":2,"method":"session/new","params":{"cwd":"/tmp","mcpServers":[]}}   → result.sessionId
#   {"jsonrpc":"2.0","id":3,"method":"session/prompt","params":{"sessionId":"...","prompt":[{"type":"text","text":"..."}]}}
#   → stream of session/update (agent_message_chunk) frames, then {"id":3,"result":{"stopReason":"end_turn",...}}
```

**Key facts (param types are strict — wrong types return -32602 `Invalid params`):**
- `initialize` params require `protocolVersion` as an **integer** (1) and `mcpServers` as an **array** (`[]`). A string protocolVersion or object mcpServers is rejected.
- `session/new` params are `{cwd, mcpServers: []}` — the agent is **not** chosen here; `opencode acp` has **no `--agent` flag**.
- `session/prompt` takes `prompt: [ContentBlock]` (e.g. `{"type":"text","text":"..."}`), **not** OpenAI-style `messages: [{role, content}]`. It is async: expect `session/update` notifications then a final `id:<n>` result with `stopReason`.
- `--cwd` sets the project directory (default: `~`). Each specialist needs its own `--cwd` for isolation.
- **Closing the SSH process closes the remote ACP session** — the bridge must manage the SSH process lifecycle explicitly.
- To verify: `timeout 5 opencode acp --cwd /tmp 2>/dev/null & sleep 2; kill %1` — if it starts without error, the ACP transport is ready.

## OmniRoute Credential Model (read-only integration)

OmniRoute's management surface (MCP, A2A, `omniroute mcp call`, `openapi`, `tokens`) is 401-gated. A read-only Hermes↔OmniRoute integration uses **`omniroute mcp`** over **stdio (no public port)** with a **scoped `read` token** minted via `omniroute tokens create --name mcp-read --scope read`. Keep the gateway key and any `admin`/`write` token root-only; never grant the orchestrator an admin token. Expose only least-priv tools (models, health, usage/quota, provider status, skills discovery, memory read) and add more only when needed.

# OmniRoute Provider Config (Debian/remote)

To point OpenCode at an OmniRoute gateway:

```jsonc
// ~/.config/opencode/opencode.jsonc
{
  "provider": {
    "omniroute": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "OmniRoute",
      "options": { "baseURL": "http://127.0.0.1:20128/v1", "apiKey": "{OMNIROUTE_API_KEY}" },
      "models": {
        "auto/best-coding": { "name": "OmniRoute best-coding" },
        "auto/best-reasoning": { "name": "OmniRoute best-reasoning" }
      }
    }
  },
  "model": "omniroute/auto/best-coding"
}
```

`"apiKey": "{OMNIROUTE_API_KEY}"` is a **literal env-var placeholder string** — OpenCode substitutes it at runtime from the process env. Do not hardcode the actual key in the config file. The key must be available in the OpenCode process env (via `.env` loading at daemon startup, `export` in shell profile, or passed by the bridge).

**Pitfall:** If `OMNIROUTE_API_KEY` is not set in the OpenCode process env, `opencode run` will silently fall back to a different provider or fail with a confusing error — always verify with `opencode run 'PONG'` and check that the model shown in output starts with `omniroute/` (not `openrouter/` or another provider).

**Pitfall:** `omniroute setup-opencode` (the OmniRoute CLI subcommand) can generate this config automatically from the live model catalog, but it requires a **valid API key** in `OMNIROUTE_API_KEY` env and access to the OmniRoute HTTP API. If the OmniRoute CLI's key management is broken (e.g., missing `better-sqlite3` native module), fall back to hand-writing the config above.

## Agent Definition & Permissions (v1.19.0 — verified)

Agents are defined in `~/.config/opencode/opencode.jsonc` under `"agent": { "<name>": { "mode", "model", "description", "tools" } }`.

- **`tools` is an object of `{tool: bool}`** — `true` allows, `false` denies. Tool vocabulary: `bash, read, edit, glob, grep, webfetch, websearch, task, todowrite, lsp, skill`. The older `permission: {edit: "allow"}` shape is **silently ignored**; only `tools` is honored. A malformed `tools` (e.g. an array, or `"allow"` strings) makes `opencode agent list` / `run` fail with `Configuration is invalid`.
- **To drive a specialist independently, set `"mode": "primary"`.** A `"subagent"`-mode agent silently falls back to the `build` primary under `opencode run --agent <name>` (you get a `! agent "<name>" is a subagent, not a primary agent. Falling back to default agent` notice).

**Pitfall (do NOT rely on the permission config for isolation):** In OpenCode v1.19.0 a `"tools": {"edit": false}` rule is registered and shown in `opencode agent list` (as a `permission: edit / action: deny` entry), but it is **NOT hard-enforced at runtime** — a read-only QA/diagnostics agent will still write files when it calls the `edit` tool. Agent-level `tools` denies are advisory in this version. Treat read-only / controlled-write specialists as **behavioral** constraints (their prompt says so) and enforce true filesystem isolation with separate Unix users or containers, not the agent config.

## One-Shot Tasks

Use `opencode run` for bounded, non-interactive tasks. Drive a named specialist with `--agent <name>` (agent must be `mode: primary`):

```
terminal(command="opencode run -m omniroute/auto/best-coding --agent diagnostics 'List Docker containers and their health. Do not modify anything.'", workdir="~/project")
```

Attach context files with `-f`:

```
terminal(command="opencode run 'Review this config for security issues' -f config.yaml -f .env.example", workdir="~/project")
```

Show model thinking with `--thinking`:

```
terminal(command="opencode run 'Debug why tests fail in CI' --thinking", workdir="~/project")
```

Force a specific model:

```
terminal(command="opencode run 'Refactor auth module' --model openrouter/anthropic/claude-sonnet-4", workdir="~/project")
```

## Interactive Sessions (Background)

For iterative work requiring multiple exchanges, start the TUI in background:

```
terminal(command="opencode", workdir="~/project", background=true, pty=true)
# Returns session_id

# Send a prompt
process(action="submit", session_id="<id>", data="Implement OAuth refresh flow and add tests")

# Monitor progress
process(action="poll", session_id="<id>")
process(action="log", session_id="<id>")

# Send follow-up input
process(action="submit", session_id="<id>", data="Now add error handling for token expiry")

# Exit cleanly — Ctrl+C
process(action="write", session_id="<id>", data="\x03")
# Or just kill the process
process(action="kill", session_id="<id>")
```

**Important:** Do NOT use `/exit` — it is not a valid OpenCode command and will open an agent selector dialog instead. Use Ctrl+C (`\x03`) or `process(action="kill")` to exit.

### TUI Keybindings

| Key | Action |
|-----|--------|
| `Enter` | Submit message (press twice if needed) |
| `Tab` | Switch between agents (build/plan) |
| `Ctrl+P` | Open command palette |
| `Ctrl+X L` | Switch session |
| `Ctrl+X M` | Switch model |
| `Ctrl+X N` | New session |
| `Ctrl+X E` | Open editor |
| `Ctrl+C` | Exit OpenCode |

### Resuming Sessions

After exiting, OpenCode prints a session ID. Resume with:

```
terminal(command="opencode -c", workdir="~/project", background=true, pty=true)  # Continue last session
terminal(command="opencode -s ses_abc123", workdir="~/project", background=true, pty=true)  # Specific session
```

## OpenCode V2 Co-Install & Remote App Access

> **STATUS (2026-11-29): OpenCode was fully uninstalled on cejtest.** The V2 user-local binary (`~/.opencode/`), both systemd user units (`opencode-web.service`, `opencode-web-v1-backup.service`), `~/.config/opencode/`, and `~/.local/share/opencode/` were deleted. The global npm package `opencode-ai@1.19.0` (`/usr/lib/node_modules/opencode-ai` → `/usr/bin/opencode`) remains root-owned and needs `sudo` to remove. Port 4096 is free. The sections below describe the V2 install/rollback workflow for when it is re-installed.

```
# Installs to ~/.opencode/bin/opencode (does NOT touch /usr/bin/opencode):
curl -fsSL https://opencode.ai/v2/install | bash
# Verify:
~/.opencode/bin/opencode --version    # v2.4.2+
```

V2 adds three commands absent from 1.x: `opencode service start|stop|status|set|unset`, `opencode pair [--url http://IP:PORT]`, `opencode serve`. The 1.x binary remains intact for rollback.

### V2 service + pairing workflow (the correct mobile-app path)

```
# 1. Stop any v1.x systemd unit that owns the port
systemctl --user stop opencode-web.service   # frees port 4096

# 2. Configure V2 service (hostname, port)
~/.opencode/bin/opencode service set hostname 100.122.7.62
~/.opencode/bin/opencode service set port 4096

# 3. Start V2 background service (runs in the repo's cwd)
cd /path/to/repo && ~/.opencode/bin/opencode service start

# 4. Generate a fresh pairing link (expires in 5 min, single-use)
~/.opencode/bin/opencode pair --url http://100.122.7.62:4096
# → prints a QR code + a one-time URL the phone/browser opens
```

The pairing link opens in the phone's browser (Chrome/Safari with Tailscale connected). It registers the app session against the V2 server — no username/password needed (V2 replaced Basic Auth with pairing tokens).

### Rollback

If V2 misbehaves, stop it and restore the v1.19.0 service:
```
~/.opencode/bin/opencode service stop
systemctl --user start opencode-web.service   # the old v1.19.0 unit
```

## Remote Web UI over Tailscale (phone / second machine as client)

See `references/remote-health-check.md` for the full health-check script, node-exporter textfile collector setup, and 6-rule Prometheus alert group.

Expose a running OpenCode so a phone or another machine drives it through a browser or the OpenCode Mobile app. **Command surface is version-gated — check `opencode --version` first.**

| Capability | Classic 1.19.0 (this box) | OpenCode 2 |
|---|---|---|
| Headless server | `opencode serve` / `opencode web` (`--hostname`, `--port`, `--mdns`) | same, plus `opencode service start/status/set` |
| Mobile pairing | **absent** — browser client only | `opencode pair [--url http://IP:PORT]` (QR + one-time auth) |
| Auth | **none** by default — logs `OPENCODE_SERVER_PASSWORD is not set; server is unsecured` | configurable server password |

v1.x **does** support Basic Auth via env vars (`OPENCODE_SERVER_USERNAME` + `OPENCODE_SERVER_PASSWORD`, confirmed in the binary's strings). To enable it:

```bash
mkdir -p ~/.config/opencode && chmod 700 ~/.config/opencode
umask 077
PW=$(openssl rand -hex 32)
printf 'OPENCODE_SERVER_USERNAME=opencode\nOPENCODE_SERVER_PASSWORD=%s\n' "$PW" > ~/.config/opencode/server.env
unset PW
chmod 600 ~/.config/opencode/server.env
# In the systemd user unit [Service]:
#   EnvironmentFile=%h/.config/opencode/server.env
systemctl --user daemon-reload && systemctl --user restart opencode-web.service
# Verify: curl http://IP:4096/ → 401; curl -u opencode:$PW http://IP:4096/ → 200
```

When V2 replaces the server, Basic Auth is **replaced** by the pairing-token model — the app no longer sends username/password.

**Pitfall — cron D-Bus user bus:** a cron job running `systemctl --user is-active` gets `Failed to connect to user scope bus via local transport: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined` → the check **always fails** in a cron context even when the unit is active. In health-check scripts, fall back to `pgrep -f "<process-name>"` when `systemctl --user` errors out. This produced a live `service_active=0` false-negative while the service was running. Verify in the exact cron context with `env -i HOME=$HOME PATH=/usr/bin:/bin bash -c '<script>'`. The health-check `.prom` file must be written atomically (temp file → `mv`) and kept world-readable (`644`, dir `755`) so the node-exporter container (uid 65534) can read it with a read-only mount.

- **Bind to the Tailscale IP, not `0.0.0.0`.** `opencode web --hostname 100.122.7.62 --port 4096` drops all LAN/docker/loopback reach (probe each IP to confirm the non-Tailscale ones return HTTP 000) and leaves only Tailnet-authorized devices able to connect. This is strictly better than installing UFW on a box that may have no firewall at all — verify firewall tooling exists before assuming a `tailscale0`-only rule is possible: `for t in ufw nftables iptables firewalld; do command -v $t; done`. Tailscale membership still authenticates the *device set*, not individual users.
- **Never `docker compose down` / recreate the whole stack** to pick up a config change — recreate only the affected service.
- **Working directory matters**: launch from the repo you want OpenCode to open (`cd /path/to/repo && opencode web …`); a wrong cwd opens a different project context. Verify with `readlink /proc/$(pgrep -f "opencode web"|head -1)/cwd`.
- **Persist via a systemd *user* unit + linger**, not a bare foreground process: write `~/.config/systemd/user/opencode-web.service` (`WorkingDirectory=/repo`, `ExecStart=<opencode> web --hostname <tailscale-ip> --port 4096`, `Restart=on-failure`), then `systemctl --user daemon-reload && systemctl --user enable --now opencode-web.service` and `loginctl enable-linger <user>` so it survives logout and reboot.

Phone connection: enable Tailscale on the phone → confirm the host is online → browser to `http://<tailscale-ip>:<port>`. No app pairing on 1.19.0.

## Common Flags

| Flag | Use |
|------|-----|
| `run 'prompt'` | One-shot execution and exit |
| `--continue` / `-c` | Continue the last OpenCode session |
| `--session <id>` / `-s` | Continue a specific session |
| `--agent <name>` | Choose an OpenCode agent (build/plan/primary named agents); subagents fall back to build |
| `--model provider/model` | Force specific model |
| `--format json` | Machine-readable output/events |
| `--file <path>` / `-f` | Attach file(s) to the message |
| `--thinking` | Show model thinking blocks |
| `--variant <level>` | Reasoning effort (high, max, minimal) |
| `--title <name>` | Name the session |
| `--attach <url>` | Connect to a running opencode server |

## Procedure

1. Verify tool readiness:
   - `terminal(command="opencode --version")`
   - `terminal(command="opencode auth list")`
2. For bounded tasks, use `opencode run '...'` (no pty needed).
3. For iterative tasks, start `opencode` with `background=true, pty=true`.
4. Monitor long tasks with `process(action="poll"|"log")`.
5. If OpenCode asks for input, respond via `process(action="submit", ...)`.
6. Exit with `process(action="write", data="\x03")` or `process(action="kill")`.
7. Summarize file changes, test results, and next steps back to user.

## PR Review Workflow

OpenCode has a built-in PR command:

```
terminal(command="opencode pr 42", workdir="~/project", pty=true)
```

Or review in a temporary clone for isolation:

```
terminal(command="REVIEW=$(mktemp -d) && git clone https://github.com/user/repo.git $REVIEW && cd $REVIEW && opencode run 'Review this PR vs main. Report bugs, security risks, test gaps, and style issues.' -f $(git diff origin/main --name-only | head -20 | tr '\n' ' ')", pty=true)
```

## Parallel Work Pattern

Use separate workdirs/worktrees to avoid collisions:

```
terminal(command="opencode run 'Fix issue #101 and commit'", workdir="~/.hermes/cache/scratch/issue-101", background=true, pty=true)
terminal(command="opencode run 'Add parser regression tests and commit'", workdir="~/.hermes/cache/scratch/issue-102", background=true, pty=true)
process(action="list")
```

## Session & Cost Management

List past sessions:

```
terminal(command="opencode session list")
```

Check token usage and costs:

```
terminal(command="opencode stats")
terminal(command="opencode stats --days 7 --models anthropic/claude-sonnet-4")
```

## Pitfalls

- Interactive `opencode` (TUI) sessions require `pty=true`. The `opencode run` command does NOT need pty.
- `/exit` is NOT a valid command — it opens an agent selector. Use Ctrl+C to exit the TUI.
- PATH mismatch can select the wrong OpenCode binary/model config.
- If OpenCode appears stuck, inspect logs before killing:
  - `process(action="log", session_id="<id>")`
- Avoid sharing one working directory across parallel OpenCode sessions.
- Enter may need to be pressed twice to submit in the TUI (once to finalize text, once to send).

## Verification

Smoke test:

```
terminal(command="opencode run 'Respond with exactly: OPENCODE_SMOKE_OK'")
```

Success criteria:
- Output includes `OPENCODE_SMOKE_OK`
- Command exits without provider/model errors
- For code tasks: expected files changed and tests pass

## Rules

1. Prefer `opencode run` for one-shot automation — it's simpler and doesn't need pty.
2. Use interactive background mode only when iteration is needed.
3. Always scope OpenCode sessions to a single repo/workdir.
4. For long tasks, provide progress updates from `process` logs.
5. Report concrete outcomes (files changed, tests, remaining risks).
6. Exit interactive sessions with Ctrl+C or kill, never `/exit`.
