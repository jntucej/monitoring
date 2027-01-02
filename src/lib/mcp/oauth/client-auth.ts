import { timingSafeEqual } from "node:crypto";
import { sha256Base64Url } from "./oauth";

export type OAuthClientBasicCredentials = {
  client_id: string;
  client_secret: string;
};

/** Decode an HTTP Basic client credential (`client_id:client_secret`). */
export function parseBasicCredentials(
  authorizationHeader: string | null,
): OAuthClientBasicCredentials | null {
  const match = /^Basic\s+(.+)$/i.exec(authorizationHeader ?? "");
  if (!match) return null;

  let decoded: string;
  try {
    decoded = Buffer.from(match[1], "base64").toString("utf8");
  } catch {
    return null;
  }

  const separator = decoded.indexOf(":");
  if (separator < 0) return null;
  return {
    client_id: decoded.slice(0, separator),
    client_secret: decoded.slice(separator + 1),
  };
}

/** Compare a client secret against a stored SHA-256 base64url hash. */
export function verifyClientSecret(
  provided: string,
  expectedHash: string | null | undefined,
): boolean {
  if (!expectedHash) return false;
  const providedHash = sha256Base64Url(provided);
  const expected = Buffer.from(expectedHash, "base64url");
  const actual = Buffer.from(providedHash, "base64url");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
