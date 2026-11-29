# WebAuthn verification (Mac proxy setup)

## Where the WebAuthn operations execute

- `src/lib/webauthn.ts` runs in the process that executes the
  `/api/auth/passkeys/register/options`, `/register/verify`,
  `/authenticate/options`, and `/authenticate/verify` routes.
- With `NEXT_DEV_API_PROXY=1`, the Mac browser's passkey calls are proxied
  to the remote backend (`http://100.122.7.62:3002`), so **challenge
  generation and verification run on the remote backend, not on the Mac**.
- `WEBAUTHN_RP_ID` (default `localhost`) and `WEBAUTHN_ORIGIN` (default
  `http://localhost:3000`) therefore only take effect in the **remote**
  `.env.dev`. The Mac `.env.local` entries are inert and are kept only to
  document the browser-facing origin. If the remote env differs, fix it
  there — never on the Mac side.

## Automated tests (Playwright virtual authenticator)

Playwright's `chromium.launchPersistentContext` + `context.virtualAuthenticator`
can register and authenticate with a software authenticator. Results only
prove the **virtual** path. Run:

```
npx playwright test tests/macro-proxy.spec.ts --project=chromium
```

(Add a virtual-authenticator spec that calls `register/options` →
enroll the virtual credential → `authenticate/options` → `verify`; each
result must be annotated "virtual".)

## Manual tests (real device / platform passkey)

- Open `http://localhost:3000` in **Chrome** (not the Playwright browser).
- Register a passkey via the UI → must succeed (platform: Touch ID / Windows Hello).
- Authenticate with that passkey → must succeed.
- Negative: open the app from `http://127.0.0.1:3000` → passkey must be
  refused by the browser because origin ≠ `WEBAUTHN_ORIGIN`.

## Camera verification (manual only)

Camera cannot be asserted from page load. Do both:

1. `getUserMedia({ video: true })` in a page context → permission prompt
   is shown and a live stream appears in the UI.
2. Scan a real test QR/ID → recognition completes and the correct entity
   is displayed.

Granting permission without a visible live stream, or a successful page
load without a stream, is **not** a pass.

## Expected outputs and troubleshooting

| Symptom | First check |
| --- | --- |
| `health` 200 but `college-info` 500/401 | Remote Postgres connection (see server side, not this Mac) |
| Login loop, no cookies | `WEBAUTHN_ORIGIN` ≠ browser origin, or cookie `Secure` mismatch on HTTP dev origin |
| `403` on every POST | Origin/Host check (CSRF middleware) — verify browser Origin is exactly `http://localhost:3000` |
| SSE silent | `/api/gate/stream` requires auth — confirm cookie present; inspect `Sec-WebSocket`/SSE headers |
| Passkey refused | origin/`rpID` mismatch on the **remote** backend env |
