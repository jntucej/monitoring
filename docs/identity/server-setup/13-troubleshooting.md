# Troubleshooting

**Step 13 of 14** · Prerequisites: Steps 1–12 complete.

---

## Purpose

Fast diagnosis table for the common identity failures.

## Symptom → cause → fix

| Symptom | Likely cause | Fix |
|---|---|---|
| `/sso/google` returns 503 `PROVIDER_NOT_CONFIGURED` | Google provider record missing or `enabled=false` | Complete + save the **Google SSO Setup Wizard**. |
| Callback 404 on the public domain | Cloudflare tunnel ingress not wired to `campus.ucej.in` | Cloudflare dashboard → Networks → Tunnels → add `campus.ucej.in` → `http://localhost:80`. |
| Browser shows "unsecured" | "Always Use HTTPS" off, or user on plain `http://` | Enable SSL/TLS → Edge → "Always Use HTTPS". |
| Discovery fetch fails (404/timeout) | Issuer URL wrong, or Keycloak not behind HTTPS | Verify `KEYCLOAK_ISSUER`; confirm `https://<host>/auth/realms/college/.well-known/openid-configuration` resolves. |
| PKCE/callback rejected (`state` mismatch) | State not persisted to the callback, or cross-origin cookie blocked | Ensure same-site cookie + in-memory state ref; same origin for authorize + callback. |
| Google account links but wrong account | `email_verified` false, or institutional_id mismatch | Check `verifiedEmail` on the link; correct the provisioned `institutionalId`. |
| Unknown Google user rejected | Expected — no verified match | This is correct behaviour; provision the account first (Step 8). |
| Session revokes but user stays signed in | Stale client-side token / cookie not cleared | Force a full logout + re-auth; confirm idle timeout. |
| Admin UI 403 on an identity page | Missing IAM capability | Grant the role the required permission (e.g. `view_providers`). |
| Falco container crashes | Kernel rejects `BPF_MAP_TYPE_RINGBUF` (Debian 6.12) | Intended — `restart: "no"`. Not a fault. |

## Useful commands

```bash
# Live service health
docker compose ps

# Postgres connectivity
docker compose exec postgres psql -U <user> -d gate_monitor -c "select 1;"

# Audit recent events
docker compose exec web npx tsx -e "..."   # or via /api/v1/identity/audit
```

## Escalation

If a failure is a *credential drift* (documented password no longer works) rather than a config error, rotate the credential and record it — do not leave a silently broken login.
