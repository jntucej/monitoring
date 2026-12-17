#!/usr/bin/env bash
# Scenario 1 Mitigation: Off-host Cold Backup Sync & Encrypted Shipping
# Encrypts the latest PostgreSQL dump and uploads it to
# remote off-host cold storage (S3 / Cloudflare R2 / remote SSH target)
# to survive complete single-NVMe host loss.
#
# Encryption formats:
#   GBKV1 (default, new)  : AES-256-GCM via backup-crypto-v2.js
#                            — authenticated encryption; GCM tag inside the
#                              .enc file is the cryptographic integrity boundary
#   LEGACY (fallback)     : openssl AES-256-CBC + PBKDF2 (UNAUTHENTICATED)
#                            — kept only so the script does not hard-fail when
#                              the GCM module is absent.
#
# Legacy openssl-CBC policy: AGE-OUT.
#   Existing unauthenticated .enc files will be deleted when they exceed
#   the 8-year JNTUH cold-retention window (cold_r2_ttl_years=8).
#   Do NOT migrate them: re-encrypting does not retroactively fix the
#   integrity gap for the period they were stored without a MAC.
#   New backups always use GBKV1.
#
# S3 metadata (descriptive ONLY — NOT the integrity boundary):
#   format, key-id, plaintext-sha256, scrypt-n
#   The authenticated encrypted envelope (GCM tag / HMAC) is always
#   verified before pg_restore. S3 metadata must never substitute for
#   envelope authentication.
#
# No overwrite: if a .enc file already exists for this dump, a
# timestamped suffix is added so existing backups are never clobbered.
set -euo pipefail

BASE="/opt/monitoring"
BACKUP_DIR="${BASE}/backups/daily"
if [ ! -d "$BACKUP_DIR" ]; then
  BACKUP_DIR="${BASE}/backups-local/daily"
fi

LATEST_DUMP=$(find "${BACKUP_DIR}" -name "gate-*.sql.gz" -printf "%T@ %p\n" | sort -nr | head -n 1 | awk '{print $2}')

if [ -z "$LATEST_DUMP" ]; then
  echo "[cold-backup] ERROR: No daily dump found in ${BACKUP_DIR} to sync."
  exit 1
fi

ENCRYPTION_KEY="${COLD_BACKUP_ENCRYPTION_KEY:-${POSTGRES_PASSWORD:-gate_monitor_cold_vault_key}}"
ENCRYPTED_OUT="${LATEST_DUMP}.enc"

# Never overwrite an existing encrypted backup (protect against re-runs
# clobbering a good off-host copy with a corrupt re-encryption).
if [ -f "$ENCRYPTED_OUT" ]; then
  echo "[cold-backup] NOTE: ${ENCRYPTED_OUT} already exists — writing to timestamped copy (will not overwrite)."
  ENCRYPTED_OUT="${LATEST_DUMP}.$(date +%Y%m%d%H%M%S).enc"
fi

# ──────────────────────────────────────────────────────────────────────
# GCM encryption path (default — GBKV1)
# ──────────────────────────────────────────────────────────────────────
# backup-crypto-v2.js: AES-256-GCM, scrypt(N=16384,r=8,p=1) → 23 ms, 16 MB.
# AAD = "GBKV1|v1|<key_id>|<plaintext_sha256>"
# The GCM tag authenticates AAD + ciphertext. Sidecar .meta.json is
# descriptive only; the tag is the integrity boundary.

COLD_CRYPTO_MODULE="${COLD_CRYPTO_MODULE:-${BASE}/compose/scripts/backup-crypto-v2.js}"
COLD_BACKUP_KEY_ID="${COLD_BACKUP_KEY_ID:-gcm-v1}"

if [ -f "$COLD_CRYPTO_MODULE" ]; then
  echo "[cold-backup] Encrypting ${LATEST_DUMP} with AES-256-GCM (GBKV1, key_id=${COLD_BACKUP_KEY_ID})..."

  node --input-type=module -e "
    import { gcmEncrypt } from '${COLD_CRYPTO_MODULE}';
    import { readFileSync, writeFileSync } from 'node:fs';

    const dump = readFileSync('${LATEST_DUMP}');
    const { outPath, ptSha, keyId } = gcmEncrypt({
      plaintext: dump,
      passphrase: process.env.COLD_BACKUP_ENCRYPTION_KEY
              || process.env.POSTGRES_PASSWORD
              || 'gate_monitor_cold_vault_key',
      keyId: '${COLD_BACKUP_KEY_ID}',
      outPath: '${ENCRYPTED_OUT}',
    });

    // Descriptive sidecar (NOT the integrity boundary — GCM tag is)
    writeFileSync(outPath + '.meta.json', JSON.stringify({
      format: 'GBKV1',
      key_id: keyId,
      plaintext_sha256: ptSha,
      source_file: '${LATEST_DUMP}',
      scrypt_n: 16384,
      created_at: new Date().toISOString(),
      s3_metadata: {
        'x-amz-meta-format':           'GBKV1',
        'x-amz-meta-key-id':           keyId,
        'x-amz-meta-plaintext-sha256': ptSha,
        'x-amz-meta-scrypt-n':         '16384',
      },
    }, null, 2));

    console.log('[cold-backup] GCM encrypt OK: ptSha=' + ptSha.slice(0, 16) + '…');
  "

else
  # ────────────────────────────────────────────────────────────────────
  # Legacy openssl-CBC path (fallback only — no GCM module available)
  # ────────────────────────────────────────────────────────────────────
  echo "[cold-backup] WARNING: GCM module not found at ${COLD_CRYPTO_MODULE}." >&2
  echo "[cold-backup] Falling back to UNAUTHENTICATED openssl-CBC (legacy)." >&2
  echo "[cold-backup] Legacy files will AGE-OUT under the 8-year JNTUH window." >&2
  echo "[cold-backup] Encrypting ${LATEST_DUMP} with openssl AES-256-CBC (LEGACY)..."
  openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 \
    -in "$LATEST_DUMP" -out "$ENCRYPTED_OUT" -pass pass:"$ENCRYPTION_KEY"
  echo "[cold-backup] ⚠  LEGACY openssl-CBC backup written — NO GCM auth tag, NO HMAC."
fi

echo "[cold-backup] Encrypted payload ready: $(ls -lh "$ENCRYPTED_OUT" | awk '{print $5}')"

# ──────────────────────────────────────────────────────────────────────
# Legacy file detection (operator diagnostic)
# openssl-CBC files start with "Salted__"; GCM files start with "GBKV".
# ──────────────────────────────────────────────────────────────────────
LEGACY_COUNT=0
while IFS= read -r f; do
  if head -c8 "$f" 2>/dev/null | grep -q 'Salted__'; then
    LEGACY_COUNT=$((LEGACY_COUNT + 1))
  fi
done < <(find "${BACKUP_DIR}" -name '*.sql.gz.enc' 2>/dev/null)

if [ "$LEGACY_COUNT" -gt 0 ]; then
  echo "[cold-backup] Note: ${LEGACY_COUNT} legacy openssl-CBC .enc file(s) detected (unauthenticated)." >&2
  echo "[cold-backup] Policy: AGE-OUT under 8-year JNTUH cold-retention window." >&2
  echo "[cold-backup] New backups use GBKV1 (AES-256-GCM, authenticated)." >&2
fi

# ──────────────────────────────────────────────────────────────────────
# Remote Destination (S3 / R2 or Remote SCP / RSYNC)
# S3 metadata is descriptive only. The GCM tag / HMAC inside the .enc
# file is always the cryptographic integrity boundary.
# ──────────────────────────────────────────────────────────────────────

if [ -n "${COLD_BACKUP_S3_BUCKET:-}" ]; then
  echo "[cold-backup] Uploading encrypted backup to S3 bucket: ${COLD_BACKUP_S3_BUCKET}..."
  if command -v aws >/dev/null 2>&1; then
    # Build descriptive S3 metadata from the sidecar (never from the .enc itself)
    META_ARGS=()
    if [ -f "${ENCRYPTED_OUT}.meta.json" ]; then
      FMT=$(node -e "try{console.log(JSON.parse(require('fs').readFileSync('${ENCRYPTED_OUT}.meta.json','utf8')).format)}catch{console.log('unknown')}" 2>/dev/null || echo "unknown")
      KID=$(node -e "try{console.log(JSON.parse(require('fs').readFileSync('${ENCRYPTED_OUT}.meta.json','utf8')).key_id)}catch{console.log('unknown')}" 2>/dev/null || echo "unknown")
      PSHA=$(node -e "try{console.log(JSON.parse(require('fs').readFileSync('${ENCRYPTED_OUT}.meta.json','utf8')).plaintext_sha256)}catch{console.log('unknown')}" 2>/dev/null || echo "unknown")
      META_ARGS=(
        --metadata "format=${FMT}" \
        --metadata "key-id=${KID}" \
        --metadata "plaintext-sha256=${PSHA}" \
        --metadata "scrypt-n=16384"
      )
    fi
    # shellcheck disable=SC2086
    aws s3 cp "$ENCRYPTED_OUT" "s3://${COLD_BACKUP_S3_BUCKET}/backups/$(basename "$ENCRYPTED_OUT")" \
      "${META_ARGS[@]+"${META_ARGS[@]}"}" \
      --content-type "application/octet-stream" 2>/dev/null || \
    aws s3 cp "$ENCRYPTED_OUT" "s3://${COLD_BACKUP_S3_BUCKET}/backups/$(basename "$ENCRYPTED_OUT")"
    echo "[cold-backup] ✓ S3 sync completed successfully."
  else
    echo "[cold-backup] aws CLI not installed; encrypted file preserved locally."
  fi

elif [ -n "${COLD_BACKUP_REMOTE_HOST:-}" ]; then
  echo "[cold-backup] Syncing via scp to ${COLD_BACKUP_REMOTE_HOST}..."
  scp -o StrictHostKeyChecking=accept-new "$ENCRYPTED_OUT" "${COLD_BACKUP_REMOTE_HOST}:/backups/cold/"
  echo "[cold-backup] ✓ Remote scp sync completed."

else
  echo "[cold-backup] ERROR: no off-host destination configured (COLD_BACKUP_S3_BUCKET / COLD_BACKUP_REMOTE_HOST). Encrypted archive is only on the source host — this is NOT a backup." >&2
  exit 2
fi
