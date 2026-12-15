# Reverse Proxy & HTTPS

**Step 10 of 14** · Prerequisites: Steps 1–9 complete.

---

## Purpose

Terminate TLS at the edge so OIDC endpoints, the OAuth callback, and the admin console are all served over HTTPS. Browsers will not run PKCE/OIDC callback exchanges over insecure origins.

## A. Hostname mapping

| Service | Public hostname | Backend |
|---|---|---|
| Monitoring app | `campus.ucej.in` | `http://localhost:3000` (Next) via `:80` Caddy |
| Keycloak admin + OIDC | `campus.ucej.in/auth` | `http://localhost:8080` (Keycloak) via `:80` |

The app's OIDC callback is `https://campus.ucej.in/identity/oidc/callback` (Step 6). Keycloak must be reachable at `https://campus.ucej.in/auth` for discovery + token exchange.

## B. Caddyfile sketch

```
campus.ucej.in {
  encode zstd gzip

  # Monitoring app (Next.js on :3000 behind :80 Caddy reverse proxy)
  handle /auth/* {
    reverse_proxy keycloak:8080
    header_up X-Forwarded-Proto https
    header_up X-Forwarded-Host campus.ucej.in
  }

  handle {
    reverse_proxy localhost:80   # or localhost:3000, depending on layout
    header_up X-Forwarded-Proto https
    header_up X-Forwarded-Host campus.ucej.in
  }

  # Security headers
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    X-Content-Type-Options "nosniff"
    X-Frame-Options "DENY"
    Referrer-Policy "strict-origin-when-cross-origin"
  }
}
```

> Adapt the backend ports to your actual layout. The Keycloak port is bound to `127.0.0.1:8080` and only reachable through this proxy.

## C. Cloudflare (if in front of Caddy)

- **SSL/TLS → Edge → "Always Use HTTPS": On** — fixes the "unsecured" flag.
- **SSL/TLS → Origin → Full (Strict)** — verifies the Caddy cert.
- Ensure the tunnel/ingress routes `campus.ucej.in` → `http://localhost:80`. A 404 (0 bytes) from the edge with a 200 from the local origin means the tunnel ingress is not wired.

## Verification

```bash
curl -I https://campus.ucej.in/                 # 200, TLS valid
curl -I https://campus.ucej.in/auth/realms/college/.well-known/openid-configuration
curl -s  https://campus.ucej.in/identity/oidc/callback   # reaches the app, not a 404
```

Confirm the HSTS header is present and the cert chain is trusted (`openssl s_client`).
