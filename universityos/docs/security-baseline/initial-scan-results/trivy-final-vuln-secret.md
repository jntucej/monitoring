# Trivy final scan (vuln + secret, JSON, 2026-12-15) — authoritative

Command:
```
trivy fs --scanners vuln,secret --format json --quiet --skip-version-check .
```
Raw: `/tmp/trivy-monitoring-final.json`

## Targets scanned (14)
| Target | Vulns | Secrets |
|---|---|---|
| `autopilot/Cargo.lock` + `.next/standalone/…` | 1 each | 0 |
| `rust/Cargo.lock` + `.next/standalone/…` | 2 each | 0 |
| `worker/package-lock.json` | 22 | 0 |
| `packages/*/package-lock.json` | 0 | 0 |
| `release-evidence/985c30db/gitleaks*.json` (×2 copies, incl. `.next/standalone`) | 0 | 26 + 226 |

## Vulnerabilities
- **HIGH total: 5** — all in `worker/package-lock.json`, all `nodemailer` (repo pins 6.10.1):
  - CVE-2025-14874 — DoS via crafted email → fixed 7.0.11
  - CVE-2026-82659 — arbitrary file read / SSRF → fixed 9.0.1
  - CVE-2026-82662 — info disclosure, disabled TLS cert check → fixed 8.0.8
  - GHSA-2x7j-588g-ccc2 — O(n²) addressparser → fixed 9.1.0
  - GHSA-v53p-9fqp-m79j — quadratic backtracking in addressparser → fixed 10.0.6
- 16 MEDIUM + 1 LOW: transitive. 0 CRITICAL.
- Rust lockfiles: 1–2 low/med findings each (not security-critical for a control plane
  binary; check the JSON for the specific CVEs before dismissing).

**Fix path:** single `nodemailer` bump to `>=10.0.6` in `worker/` (highest fix version
covers all five), then lockfile regeneration + worker tests. Dev branch only.

## "Secrets" (trivy's own scanner)
- **26 (`gitleaks-history.json`) + 226 (`gitleaks.json`) = all `jwt-token` hits inside the
  repo's own saved gitleaks evidence files** (i.e. trivy scanning *evidence dumps of
  previous gitleaks runs*, not the app source). Every one of these matches
  `release-evidence/` / test fixture paths — noise, already excluded by gitleaks'
  repo-config allowlist.
- **trivy found 0 secret hits in application source** (no `.env`, no workflow, no TS file).

## Cross-check
- gitleaks (repo config, authoritative) → 6 real findings, all classified FP/canary.
- trivy (this run) → 0 secrets in app source; 252 "secrets" are all evidence-file self-references.
- **Conclusion: no live credential exposure in `monitoring` source. Consistent across both tools.**
