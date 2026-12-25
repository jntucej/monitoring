# Runbook: `telegram_sysadmin_triggers`

**Alert:** Telegram sysadmin trigger alerts not firing / bot unresponsive
**Severity:** SEV-3
**Runbook URL:** /sysadmin/runbooks#telegram-sysadmin-triggers

## What this means
SysAdmin triggers (Alertmanager → Telegram, bot commands, anomaly suspension)
depend on `TELEGRAM_BOT_TOKEN` + chat IDs + webhook secret. If any is missing
or stale, alerts silently no-op and `/sysadmin/bot` shows zero linked users.

## Configuration steps

### 1. Environment variables (`.env` on server, never committed)
```
TELEGRAM_BOT_TOKEN=<bot token from @BotFather>
TELEGRAM_CHAT_ID=<sysadmin group chat id>
TELEGRAM_CRITICAL_CHAT_ID=<optional separate critical chat>
TELEGRAM_BOT_USERNAME=<bot username without @>
TELEGRAM_WEBHOOK_SECRET=<openssl rand -hex 32>
ALERTMANAGER_WEBHOOK_TOKEN=<openssl rand -hex 32>
```

### 2. Register the bot webhook (once per deploy)
```bash
curl -s "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  -d "url=https://<host>/api/telegram/webhook" \
  -d "secret_token=${TELEGRAM_WEBHOOK_SECRET}" | jq
```
Verify: `curl .../getWebhookInfo | jq`.

### 3. Configure Alertmanager to call the app
In `prometheus/alertmanager.yml` (or compose), add a receiver:
```yaml
receivers:
  - name: telegram
    webhook_configs:
      - url: http://gate_web:3000/api/webhooks/alertmanager
        http_config:
          authorization:
            type: Bearer
            credentials: <ALERTMANAGER_WEBHOOK_TOKEN>
route:
  receiver: telegram
  group_wait: 30s
```

### 4. Restart services
```bash
docker compose --env-file /opt/monitoring/env/production.env up -d --force-recreate web worker
```

### 5. Verify end-to-end
- SysAdmin → Bot page shows linked/verified users.
- Trigger a test alert: `curl -X POST .../api/webhooks/alertmanager` with a
  sample payload + the token; confirm Telegram message arrives.
- Run `/campus`, `/alerts` in the bot chat as a sysadmin user.

## Manual steps on failure
```bash
# Check token configured
docker exec gate_web env | grep TELEGRAM_BOT_TOKEN

# Test bot API directly
curl -s "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getMe" | jq

# Check webhook status
curl -s "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo" | jq

# Inspect app logs
docker logs gate_web --tail 50 | grep -i telegram
```

## Kill switch
Unset `TELEGRAM_BOT_TOKEN` and recreate `web`/`worker`; alerts fall back to
the `alerts` table + dashboard banner only.

## Escalation
- 15 min: sysadmin
- 1 hour: principal
- 4 hours: emergency contact list
