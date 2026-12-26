# S0 — Risk Register (monitoring repo, 2026-12-15)

## Vulnerability findings (trivy fs)
- **Total: 22 findings** (1 LOW, 16 MEDIUM, 5 HIGH, 0 CRITICAL) in the npm lockfile.
- **HIGH** — `nodemailer` CVE-2025-14874: DoS via crafted email. Fixed in 7.0.11; repo pins 6.10.1.
- 4 additional HIGH findings in lockfile — see `/tmp/trivy-monitoring.txt` full output.
- 16 MEDIUM: mostly transitive dependencies.
- 1 LOW.

## Secret findings (gitleaks, repo config `gitleaks-ci.toml`, 8.18.4)
**393 total current-file findings; 387 noise** (release-evidence JSON dumps, repomix output,
test fixtures, seed scripts, README). **6 real findings — all classified 2026-12-15,
all false positives or intentional:**

| File | Rule | Line | Classification |
|---|---|---|---|
| `.github/workflows/ci.yml` | generic-api-key | 94–96 | **FP** — `ci_dummy_jwt_secret_*` / `ci_dummy_internal_mw_secret_*` / `ci_dummy_mfa_enroll_secret_*` are hardcoded dummy env values explicitly commented as CI test placeholders (validate-env.js production-assertion bypass). Not real credentials. |
| `.github/workflows/infrastructure.yml` | generic-api-key | 33 | **FP** — `ci_dummy_postgres_password_123` / `ci_dummy_redis_password_123` / `ci_dummy_cron_secret_123` / `ci_dummy_tunnel_token`, same pattern. |
| `.github/workflows/security.yml` | aws-access-token | 71 | **Intentional canary** — `AKIAIOSFODNN7EXAMPLE` / `..._CANARY` are the AWS documentation example key, used deliberately as tripwire fixtures in a secret-detection regression test. |
| `scripts/master-backup.sh` | aws-access-token | 106 | **Intentional tripwire** — documented "Control 7: Canary backup credential tripwire"; a fake secondary AWS credential pair that fires an immediate alert if ever actually called by AWS. Real backup flow never uses it. |

**No genuine leaked credentials found.** No rotation is required.

(An earlier `--no-git` run with a looser config matched 833 including 2 `supabaseClient.ts`
jwt lines; the repo's own `gitleaks-ci.toml` excludes `supabaseClient.ts` as an allowlisted
anon-key file, which is why the authoritative 6-finding set above is the correct result.
Re-verify that allowlist is still correct before relying on it.)

## Existing controls (verified present, unchanged)
- UFW default-deny; container `cap_drop ALL` + `no-new-privileges`; Caddy security headers.
- Keycloak admin API returns 401 to unauth (correct wall); RLS on institutional data.
- pino redaction; LLM credential isolation (model never sees OAuth tokens — frozen architecture §2).
- Falco runtime-security container is present **but non-functional**: the host kernel rejects
  `BPF_MAP_TYPE_RINGBUF` (documented 2026-12-14) — eBPF probe cannot attach, so no live alerts.

## Missing controls (gaps)
- No malware scanning (ClamAV / YARA not installed).
- No SCA/SAST in CI; no SBOM.
- No cross-service incident correlation (each project monitors itself; no shared incident layer).
- No security-intelligence service (the "Sentinel" role in the ecosystem is unimplemented;
  Sentinella is an unrelated upstream OSS system monitor).

## Protected boundaries (unchanged, per directive)
- **Gate Monitor:** no migrations, restarts, rebuilds, resource changes, or auth-model changes.
- **AUTOPILOT:** frozen concurrency=1, model gateway, worker model, resource budgets, persistence.
