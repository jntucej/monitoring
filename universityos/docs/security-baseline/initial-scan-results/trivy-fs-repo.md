# Trivy FS Scan (vuln + secret, monitoring repo)

Command: `trivy fs --scanners vuln,secret .`

```
4090     "File": "/opt/monitoring/compose/tests/gate/lib/barcode.test.ts",
────────────────────────────────────────


MEDIUM: JWT (jwt-token)
════════════════════════════════════════
JWT token
────────────────────────────────────────
 release-evidence/985c30db/gitleaks.json:4108 (offset: 239797 bytes)
────────────────────────────────────────
4106     "StartColumn": 23,
4107     "EndColumn": 84,
4108 [   "Match": "*************************************************************'",
4109     "Secret": "*************************************************************",
────────────────────────────────────────


MEDIUM: JWT (jwt-token)
════════════════════════════════════════
JWT token
────────────────────────────────────────
 release-evidence/985c30db/gitleaks.json:4109 (offset: 239875 bytes)
────────────────────────────────────────
4107     "EndColumn": 84,
4108     "Match": "*************************************************************'",
4109 [   "Secret": "*************************************************************",
4110     "File": "/opt/monitoring/compose/tests/gate/routes/verify-pass-route.test.ts",
────────────────────────────────────────
```
