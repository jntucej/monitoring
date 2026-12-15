# Rollback & Recovery

**Step 14 of 14** · Prerequisites: Steps 1–13 complete.

---

## Purpose

How to roll back a bad change and how to recover administrator access.

## A. Rolling back a deployment

The deploy path is manual:

```bash
cd /opt/monitoring && bash /root/monitoring/scripts/master-backup.sh
cd /opt/monitoring/compose
docker tag monitoring-web:latest monitoring-web:rollback
docker compose build web
docker compose run --rm -T migrate          # migrations are idempotent
docker compose up -d --no-deps web caddy
```

To roll back the **web image** only:

```bash
cd /opt/monitoring/compose
docker compose stop web caddy
# restore the tagged rollback image, then
docker compose up -d --no-deps web caddy
```

Migrations are **additive + idempotent** (`ON CONFLICT ... DO NOTHING`, `ADD COLUMN IF NOT EXISTS`); there is no destructive down-migration. A rollback does not lose data.

## B. Administrator recovery procedure

If no admin can sign in:

1. Confirm a trusted admin still holds an active session (**Identity → Sessions**).
2. If all admin sessions are revoked/expired, reset via the **platform bootstrap credential** (out-of-band, not the UI).
3. Revoke the compromised session(s) (**Identity → Recovery**).
4. Rotate the affected provider secrets (Keycloak / Google client secret).
5. Confirm the recovery actions appear in **Identity → Audit**.

## C. Credential rotation

```bash
# Replace a rotated credential in .env / secret manager, then:
docker compose up -d
```

Record every rotation in the credential runbook (`docs/quality/CREDENTIAL_DRIFT_RUNBOOK.md`).

## D. When to stop and report

If rollback + recovery still leaves the stack unhealthy, **stop**, back up again, and report the exact failure — do not force-forward through a broken state.
