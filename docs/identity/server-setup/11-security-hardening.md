# Security Hardening

**Step 11 of 14** · Prerequisites: Steps 1–10 complete.

---

## Purpose

Harden the identity surface so the OAuth/OIDC flow and the admin console cannot be abused.

## A. OAuth / OIDC hardening

| Control | Setting | Why |
|---|---|---|
| PKCE | `S256` (never `plain`) | Prevents authorization-code interception. |
| `state` parameter | required, validated on callback | CSRF protection. |
| `code_verifier` | stored server-side (in-memory ref on this host) | Completes the PKCE exchange. |
| Redirect URIs | exact HTTPS, no wildcards, allowlisted | Open-redirect prevention. |
| `email_verified` gate | link only when `true` | No unverified email auto-linking. |
| Token lifetime | short-lived access tokens | Limits blast radius. |
| Store Google refresh tokens | OFF | No long-lived Google credential retention. |

## B. Secret handling

- Google client secret + Keycloak client secret: **server-side only** (IDP record / secret manager).
- Never in `.env` committed to Git, frontend bundles, logs, or the config export.
- Rotation: replace the IDP secret in Keycloak, then re-test discovery + a live sign-in.

## C. Session hardening

| Setting | Value |
|---|---|
| `sessionTtlHours` | 8 (or per policy) |
| `maxConcurrent` | 5 |
| `idleTimeoutMin` | 30 |
| Cookie flags | `Secure`, `HttpOnly`, `SameSite=Lax` |
| Failed-login lockout | `maxFailedAttempts=5`, `lockoutMin=15` |

## D. Network / host

- Keycloak bound to `127.0.0.1:8080` — reachable only via the reverse proxy.
- Least-privilege DB users; Keycloak uses its **own** database.
- Caddy runs with minimal capabilities (`CHOWN, SETGID, SETUID, NET_BIND_SERVICE`).
- Monitoring via Falco where the kernel permits (on Debian 6.12 the ring-buffer BPF map is unavailable — Falco is intentionally `restart: "no"` rather than loop).

## E. Access control

- Identity routes are gated by IAM capability checks (`withIamAuth`); the UI is not the boundary.
- High-risk governance actions follow the two-person (admin + steward) contract.
- Admin console requires an active session; recovery procedure in Step 12.

## Verification

- `curl -I` shows HSTS + security headers.
- Attempt an OIDC callback with a tampered `state` → rejected.
- Confirm secret fields are `[redacted]` in **Configuration export without secrets**.
