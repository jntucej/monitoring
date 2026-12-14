# Keycloak Deployment

**Step 3 of 14** · Prerequisites: `1-google-cloud-project-setup.md`, PostgreSQL available.

---

## Architecture

```
monitor.jntuhcej.edu.in:443
        │
   [Caddy / Nginx]
        │
   Keycloak :8080  ──►  PostgreSQL (keycloak_db)
        │
   /auth/realms/college  (OIDC issuer)
        │
   [Monitoring app :3000]  ──►  PostgreSQL (gate_monitor)
```

Keycloak runs as a container alongside the monitoring stack. It has its own PostgreSQL database — do **not** share the `gate_monitor` database with Keycloak.

## Steps

### A. Create a dedicated Keycloak database

```sql
-- Run as postgres superuser on the Keycloak PostgreSQL instance
CREATE ROLE keycloak WITH LOGIN PASSWORD '<STRONG_KEYCLOAK_PASSWORD>';
CREATE DATABASE keycloak_db OWNER keycloak;
```

Or if using the same PostgreSQL host as `gate_monitor`:

```sql
CREATE ROLE keycloak WITH LOGIN PASSWORD '<STRONG_KEYCLOAK_PASSWORD>';
CREATE DATABASE keycloak_db OWNER keycloak;
```

### B. Docker compose service

Add to your `docker-compose.yml`:

```yaml
  keycloak:
    image: quay.io/keycloak/keycloak:24
    container_name: keycloak
    restart: always
    environment:
      DB_VENDOR: POSTGRES
      DB_URL: jdbc:postgresql://${POSTGRES_HOST:-postgres}:5432/keycloak_db
      DB_USER: keycloak
      DB_PASSWORD: ${KEYCLOAK_DB_PASSWORD}
      KEYCLOAK_ADMIN: admin
      KEYCLOAK_ADMIN_PASSWORD: ${KEYCLOAK_ADMIN_PASSWORD}
      JAVA_OPTS: "-Xms512m -Xmx1g"
    ports:
      - "127.0.0.1:8080:8080"   # bind to localhost only; expose via reverse proxy
    volumes:
      - keycloak_data:/opt/keycloak/data
    depends_on:
      postgres:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8080/health/ready"]
      interval: 30s
      timeout: 10s
      retries: 5
      start_period: 60s

volumes:
  keycloak_data:
```

### C. Reverse proxy (Caddy)

Add to `Caddyfile`:

```
monitor.jntuhcej.edu.in {
  # ... existing app routes ...

  handle /auth/* {
    reverse_proxy keycloak:8080
  }
}
```

This makes the OIDC issuer `https://monitor.jntuhcej.edu.in/auth/realms/college`.

### D. Start and verify

```bash
docker compose up -d keycloak
docker compose logs -f keycloak
```

Wait for:

```
... Starting Keycloak ...
... Keycloak is now ready!
```

Verify:

```bash
curl -s http://127.0.0.1:8080/health/ready
# Should return: {"status":"up"}
```

## Values to record

| Value | Where it goes |
|---|---|
| Keycloak base URL | `https://monitor.jntuhcej.edu.in/auth` (or `https://auth.jntuhcej.edu.in` if using a subdomain) |
| Keycloak admin username | `admin` |
| Keycloak admin password | `KEYCLOAK_ADMIN_PASSWORD` in `.env` |
| Keycloak DB user | `keycloak` |
| Keycloak DB password | `KEYCLOAK_DB_PASSWORD` in `.env` |
| Keycloak DB name | `keycloak_db` |

## Security hardening (see `security-hardening.md`)

- Bind Keycloak to `127.0.0.1` only.
- No direct public port exposure.
- All access via HTTPS reverse proxy.
- Keycloak admin credentials in `.env`, never in git.
