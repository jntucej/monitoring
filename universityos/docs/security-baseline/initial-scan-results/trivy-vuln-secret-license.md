# M1/M6 — Trivy full scan: vuln + secret + license (2026-12-15)

Command:
```
trivy fs --scanners vuln,secret,license --skip-dirs node_modules test-results \
  playwright-report .swarm-parallel .
```
Raw output: `/tmp/trivy-monitoring-vuln-secret-license.txt`

## Vulnerabilities (npm lockfile — package.json + package-lock.json, each scanned twice = same set)
**22 findings: 5 HIGH, 16 MEDIUM, 1 LOW, 0 CRITICAL**
(all 5 HIGH are the **same** CVE — `nodemailer` CVE-2025-14874 — appearing once per
scanned lockfile target; there is effectively **one** HIGH-severity remediation item.)

HIGH:
- `nodemailer` **CVE-2025-14874** — DoS via crafted email. 6.10.1 → fixed 7.0.11.

MEDIUM: 16 — transitive dependencies.
LOW: 1.

**Top remediation:** bump `nodemailer` to `>=7.0.11` (breaking-change check required;
mail transport API changed in 7.x — needs a dev-branch test, not a direct prod patch).

## Secrets
Trivy's secret scanner reported **0** findings on this run (gitleaks, run separately, found
the 14 real ones — gitleaks is the authoritative secret result for this repo).

## Licenses
**406 findings: 389 LOW, 14 HIGH, 3 UNKNOWN**

HIGH (restricted licenses pulled in via `sharp`'s optional platform binaries):
- `@img/sharp-libvips-darwin-arm64` — LGPL-3.0-or-later
- `@img/sharp-wasm32` — Apache-2.0 AND LGPL-3.0-or-later AND MIT
- `@img/sharp-win32-arm64` — Apache-2.0 AND LGPL-3.0-or-later
- (same three repeat across the per-lockfile target scan)

Assessment: these are **transitive, platform-conditional** binaries — Linux-only deployment
never installs the darwin/win32 arm64 variants, so the LGPL/sharp license exposure in the
*running* system is `sharp`'s Linux libvips (also LGPL-linked, dynamically). No copyleft
code linking into the app itself. No action required for this deployment; recorded for the
license register.

3 UNKNOWN = packages with no detectable license (trivial).
