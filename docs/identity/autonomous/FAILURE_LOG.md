# Failure Log — Identity SSO integration

| Failure | Root cause | Fix | Regression test | Status |
|---|---|---|---|---|
| `maplibre-gl` missing from node_modules (build blocked) | dep in package.json but not installed locally | `npm install maplibre-gl@^6.20.0` | build now compiles | FIXED |
| tsc `IdentityUser`/`LinkPlus`/`u.name` in new identity pages | wrong exported names (`InstitutionalUser`, lucide `Plus`, `fullName`) | sed/patch to correct names/fields | tsc 0 identity errors | FIXED |
| OIDC discovery fetch typing (`Promise<Record>` mismatch) | `.then(r=>r.json())` in keycloak/oidc pages | await res.json() explicitly | tsc clean | FIXED |
