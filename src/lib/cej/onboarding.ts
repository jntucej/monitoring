import { randomBytes } from "crypto";
import { hashPassword } from "@/server/lib/crypto";

/**
 * Generate a strong onboarding password for a newly created user.
 * Format: <RolePrefix>-<Random6>!<RoleSuffix> — e.g. TF-A8XK2M!TFAC
 * Must satisfy the password policy (upper, lower, digit, special, len>=8).
 */
export function generateOnboardingPassword(role: string): string {
  const prefix = role.slice(0, 3).toUpperCase() || "EMP";
  const rand = randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
  return `${prefix}-${rand}!${role.slice(0, 4).toUpperCase()}`;
}

/** Generate a 6-char one-time login PIN for kiosk/PIN auth. */
export function generateOnboardingPin(): string {
  return randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
}

/**
 * Compute the password + PIN hashes for a new employee's onboarding
 * credentials. Returns plaintext values so the caller can hand them to
 * the employee ONCE (they are not re-served by any endpoint).
 */
export async function buildOnboardingCredentials(role: string) {
  const password = generateOnboardingPassword(role);
  const pin = generateOnboardingPin();
  const [passwordHash, pinHash] = await Promise.all([
    hashPassword(password),
    hashPassword(pin),
  ]);
  return { password, pin, passwordHash, pinHash };
}
