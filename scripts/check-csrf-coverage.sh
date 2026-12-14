#!/usr/bin/env bash
# check-csrf-coverage.sh — fail the build if a state-changing route ships
# without a CSRF / mutation-guard control.
#
# The scan is per-verb (a guarded GET does not vouch for a raw POST) and lives
# in scripts/check-csrf-coverage.mjs; this wrapper keeps the documented entry
# point and its exit contract stable for test:ci.
set -uo pipefail
cd "$(dirname "$0")/.."

exec node scripts/check-csrf-coverage.mjs "$@"
