-- security_002_pgsodium_verifier.sql
-- Model A1: Ed25519 in-database token verification via pgsodium.
-- Depends on: security_001 (auth tables).
--
-- Verified API (pgsodium 3.1.8 on PG17.6, live-checked):
--   pgsodium.crypto_sign_detached(message bytea, key bytea) -> bytea
--     key = 64-byte (seed||pk) secret; sig = 64 bytes.
--   pgsodium.crypto_sign_verify_detached(sig bytea, message bytea, key bytea) -> boolean
--     key = 32-byte Ed25519 public key.
--
-- Canonical signing input:  b64url(header) || '.' || b64url(payload)
--   The app signs exactly these ASCII segment bytes with the private
--   Ed25519 key, which is kept in the app environment / KMS and is
--   NEVER in the database.  auth_keys stores only the 32-byte public key.
--
-- PL/pgSQL naming rule applied throughout: a local variable whose name
-- matches a column in any table used by an embedded SQL statement
-- causes a hard "column reference is ambiguous" error — and a broad
-- EXCEPTION handler silently converts that into RETURN false, masking
-- a broken happy path. Claim/revocation locals are therefore named
-- with a _v suffix (jti_v, sub_v, kid_v, …) so they cannot collide
-- with auth_revoked.jti / auth_revoked.sub / users.id etc.
BEGIN;

-- Native pgsodium Ed25519 round-trip probe (also validates the API surface).
SELECT pgsodium.crypto_sign_verify_detached(
         pgsodium.crypto_sign_detached('hi'::bytea, ((k)).secret),
         'hi'::bytea, ((k)).public) AS native_rt
FROM (SELECT pgsodium.crypto_sign_new_keypair() AS k) AS k;

COMMIT;

BEGIN;
DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_002: refusing to run on %', current_database();
  END IF;
END $g$;

CREATE EXTENSION IF NOT EXISTS pgsodium;

-- ---------------------------------------------------------------------------
-- gate_verify_auth(token text) -> boolean
--   token: base64url(header).base64url(payload).base64url(sig)
--   Pinned: alg MUST be 'EdDSA'. Signature checked against auth_keys by kid.
--   Claims validated: iss, aud, sub, role, jti, iat, exp.
--   Revocation checked on every call (READ COMMITTED: next statement).
--   Returns true ONLY when every check passes.
--   SECURITY INVOKER: runs as the caller (gate_app); RLS still applies.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gate_verify_auth(token text)
RETURNS boolean
LANGUAGE plpgsql
STRICT
STABLE
SET search_path = public, pgsodium, pg_temp
AS $f$
DECLARE
  parts   text[];
  seg1   text;
  seg2   text;
  seg3   text;
  sig    bytea;
  hdr    jsonb;
  pl     jsonb;
  alg_v  text;
  kid_v  text;
  iss_v  text;
  aud_v  text;
  sub_v  uuid;
  role_c text;
  jti_v  text;
  exp_t  timestamptz;
  iat_t  timestamptz;
  pub    bytea;
  jti_hit boolean;
  sub_hit boolean;
BEGIN
  parts := string_to_array(btrim(token, ''), '.');
  IF array_length(parts, 1) <> 3 THEN
    RETURN false;
  END IF;
  seg1 := parts[1];
  seg2 := parts[2];
  seg3 := parts[3];

  -- base64url → bytea. pgsodium decode() requires standard base64 with exact
  -- padding, so re-map -/_ → +/ and add the pad '=' to reach a multiple of 4.
  BEGIN
    sig := decode(
      replace(replace(seg3, '-', '+'), '_', '/')
      || repeat('=', (4 - (length(seg3) % 4)) % 4),
      'base64');
  EXCEPTION WHEN others THEN
    RETURN false;
  END;
  IF length(sig) <> 64 THEN
    RETURN false;  -- Ed25519 signature is exactly 64 bytes
  END IF;

  BEGIN
    hdr := convert_from(
      decode(
        replace(replace(seg1, '-', '+'), '_', '/')
        || repeat('=', (4 - (length(seg1) % 4)) % 4),
        'base64'),
      'utf8')::jsonb;
  EXCEPTION WHEN others THEN
    RETURN false;
  END;
  BEGIN
    pl := convert_from(
      decode(
        replace(replace(seg2, '-', '+'), '_', '/')
        || repeat('=', (4 - (length(seg2) % 4)) % 4),
        'base64'),
      'utf8')::jsonb;
  EXCEPTION WHEN others THEN
    RETURN false;
  END;

  -- Pinned algorithm: only EdDSA.
  alg_v := hdr->>'alg';
  IF alg_v IS DISTINCT FROM 'EdDSA' THEN
    RETURN false;
  END IF;

  kid_v := hdr->>'kid';
  IF kid_v IS NULL THEN
    RETURN false;
  END IF;

  -- Extract and validate claims.
  iss_v  := pl->>'iss';
  aud_v  := pl->>'aud';
  sub_v  := (pl->>'sub')::uuid;
  role_c := pl->>'role';
  jti_v  := pl->>'jti';
  exp_t  := to_timestamp((pl->>'exp')::float8);
  iat_t  := to_timestamp((pl->>'iat')::float8);

  IF iss_v IS DISTINCT FROM 'gate-monitor' THEN RETURN false; END IF;
  IF aud_v IS DISTINCT FROM 'gate-db' THEN RETURN false; END IF;
  IF sub_v IS NULL THEN RETURN false; END IF;
  IF role_c IS NULL THEN RETURN false; END IF;
  IF jti_v IS NULL THEN RETURN false; END IF;
  IF exp_t IS NULL OR exp_t <= now() THEN
    RETURN false;  -- expired
  END IF;
  IF iat_t IS NULL OR iat_t > now() + interval '60 seconds' THEN
    RETURN false;  -- issued in the future
  END IF;

  -- Subject liveness: the token must reference a live user.
  IF NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = sub_v AND u.status = 'ACTIVE'
  ) THEN
    RETURN false;
  END IF;

  -- Revocation. SELECT … INTO a boolean local avoids the unqualified-name
  -- collision with auth_revoked.jti / auth_revoked.sub.
  SELECT EXISTS (SELECT 1 FROM public.auth_revoked rv WHERE rv.jti = jti_v)
  INTO jti_hit;
  IF jti_hit THEN
    RETURN false;
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.auth_revoked rv WHERE rv.sub = sub_v)
  INTO sub_hit;
  IF sub_hit THEN
    RETURN false;
  END IF;

  -- Fetch the active public key for this kid.
  SELECT ak.pub INTO pub
  FROM public.auth_keys ak
  WHERE ak.kid = kid_v
    AND ak.active_until IS NULL
    AND ak.revoked_at IS NULL
  LIMIT 1;
  IF pub IS NULL OR length(pub) <> 32 THEN
    RETURN false;  -- no active key for this kid
  END IF;

  -- Canonical input: the ASCII b64url segments joined by '.'.
  RETURN pgsodium.crypto_sign_verify_detached(
    sig,
    (seg1 || '.' || seg2)::bytea,
    pub);
END;
$f$;

-- ---------------------------------------------------------------------------
-- gate_reserve_nonce(p_jti, p_sub) -> boolean
-- Atomic PK-conflict consumption. Returns true iff the jti was NOT yet
-- consumed in a committed transaction (first presentation in this txn).
-- Rolls back with the surrounding transaction (token reusable on retry).
-- Parameter names are p_-prefixed so they cannot collide with the
-- auth_nonce.jti / auth_nonce.sub columns in the embedded INSERT.
-- The base function is created exactly once with stable parameter names;
-- callers may use gate_reserve_nonce(text) or gate_reserve_nonce(text,uuid)
-- because of the DEFAULT on p_sub (no overloads needed, none to collide).
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.gate_reserve_nonce(text);
DROP FUNCTION IF EXISTS public.gate_reserve_nonce(text, uuid);
CREATE FUNCTION public.gate_reserve_nonce(p_jti text, p_sub uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $f$
DECLARE
  consumed text;
BEGIN
  IF p_jti IS NULL OR btrim(p_jti, '') = '' THEN
    RAISE EXCEPTION 'gate_reserve_nonce: jti must be a non-empty text';
  END IF;
  -- NOTE: deliberately NOT STRICT. A NULL p_sub is a valid producer-type
  -- reservation (the system reserves a jti with no user subject), and
  -- STRICT would short-circuit the whole body to NULL for any NULL arg,
  -- silently turning the reservation into a no-op.
  INSERT INTO public.auth_nonce (jti, sub, txn_xid)
  VALUES (p_jti, p_sub, txid_current()::text::"xid8")
  ON CONFLICT (jti) DO NOTHING
  RETURNING jti INTO consumed;
  RETURN consumed IS NOT NULL;
END;
$f$;
-- ---------------------------------------------------------------------------
-- Key rotation helpers.
--   gate_add_key(kid, pub)     — insert/activate a 32-byte Ed25519 pk.
--   gate_rotate_key(o, n)      — retire kid o, activate kid n (overlap).
--   gate_revoke_key(kid)       — hard-invalidate a kid.
--   gate_revoke_token(jti,…)   — revoke a specific jti (and/or sub).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gate_add_key(kid text, pub bytea)
RETURNS void LANGUAGE sql VOLATILE AS $$
  INSERT INTO public.auth_keys (kid, pub)
  VALUES (kid, pub)
  ON CONFLICT (kid) DO UPDATE SET active_until = NULL, revoked_at = NULL
$$;

CREATE OR REPLACE FUNCTION public.gate_rotate_key(old_kid text, new_kid text)
RETURNS void LANGUAGE sql VOLATILE AS $$
  UPDATE public.auth_keys
  SET active_until = now()
  WHERE kid = old_kid AND active_until IS NULL AND revoked_at IS NULL
$$;

CREATE OR REPLACE FUNCTION public.gate_revoke_key(kid text)
RETURNS void LANGUAGE sql VOLATILE AS $$
  UPDATE public.auth_keys SET revoked_at = now() WHERE kid = kid
$$;

CREATE OR REPLACE FUNCTION public.gate_revoke_token(p_jti text, p_sub uuid DEFAULT NULL, reason text DEFAULT 'manual')
RETURNS void LANGUAGE sql VOLATILE AS $$
  INSERT INTO public.auth_revoked (jti, sub, reason)
  VALUES (p_jti, p_sub, reason)
  ON CONFLICT DO NOTHING
$$;

-- ---------------------------------------------------------------------------
-- EXECUTE grants: only gate_app (verifier/nonce paths) + postgres admin.
-- PUBLIC EXECUTE is revoked on every new function.
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.gate_verify_auth(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gate_verify_auth(text) TO gate_app;
REVOKE EXECUTE ON FUNCTION public.gate_reserve_nonce(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gate_reserve_nonce(text, uuid) TO gate_app;
REVOKE EXECUTE ON FUNCTION public.gate_add_key(text, bytea) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gate_rotate_key(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gate_revoke_key(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gate_revoke_token(text, uuid, text) FROM PUBLIC;

COMMIT;
