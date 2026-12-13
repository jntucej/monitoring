/**
 * Zod schemas for the identity module — shared between API and services.
 * Request bodies, query params, and response shapes.
 */

import { z } from "zod";

// ── Enums ────────────────────────────────────────────────────────────

export const AccountStatusSchema = z.enum([
  "active",
  "inactive",
  "suspended",
  "pending_approval",
  "provisioned",
  "deactivated",
]);

export const ProviderKindSchema = z.enum(["google", "keycloak", "oidc"]);

export const UserQuerySchema = z.object({
  q: z.string().max(200).optional(),
  role: z.string().optional(),
  department: z.string().optional(),
  status: AccountStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  sort: z.enum(["name", "created_at", "last_login"]).default("name"),
  order: z.enum(["asc", "desc"]).default("asc"),
});

export const CreateUserSchema = z.object({
  institutionalId: z.string().min(1).max(64),
  email: z.string().email().max(254),
  fullName: z.string().min(1).max(160),
  role: z.string().min(1),
  department: z.string().max(120).nullable().optional(),
  designation: z.string().max(160).nullable().optional(),
  user_type: z.enum(["student", "faculty", "staff", "admin", "other"]),
  status: AccountStatusSchema.default("provisioned"),
  academicYear: z.string().max(16).nullable().optional(),
  phone: z.string().max(32).nullable().optional(),
  externalReference: z.string().max(128).nullable().optional(),
});

export const UpdateUserSchema = z
  .object({
    email: z.string().email().max(254).optional(),
    fullName: z.string().min(1).max(160).optional(),
    department: z.string().max(120).nullable().optional(),
    designation: z.string().max(160).nullable().optional(),
    status: AccountStatusSchema.optional(),
  })
  .partial();

export const AssignRoleSchema = z.object({
  roleId: z.string().min(1),
});

export const LinkIdentitySchema = z.object({
  provider: ProviderKindSchema.default("google"),
  externalSubject: z.string().min(1).max(256),
  verifiedEmail: z.string().email().max(254),
});

export const ImportRowSchema = z.object({
  institutionalId: z.string().min(1),
  email: z.string().email(),
  fullName: z.string().min(1),
  department: z.string(),
  designation: z.string(),
  user_type: z.string(),
  status: z.string(),
  academicYear: z.string(),
  phone: z.string().optional(),
  externalReference: z.string().optional(),
});

export const ProviderConfigSchema = z.object({
  clientId: z.string().min(8).max(256),
  issuerUrl: z.string().url().nullable(),
  redirectUri: z.string().url().nullable(),
  scopes: z.array(z.string()).default(["openid", "email", "profile"]),
  pkceMethod: z.enum(["S256", "plain"]).default("S256"),
  enabled: z.boolean().default(true),
});

// ── Response envelope types (match the existing ok/err convention) ──

export const PaginationMetaSchema = z.object({
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  total_pages: z.number(),
});

export type UserQuery = z.infer<typeof UserQuerySchema>;
export type CreateUserInput = z.infer<typeof CreateUserSchema>;
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;
export type AssignRoleInput = z.infer<typeof AssignRoleSchema>;
export type LinkIdentityInput = z.infer<typeof LinkIdentitySchema>;
export type ImportRowInput = z.infer<typeof ImportRowSchema>;
export type ProviderConfigInput = z.infer<typeof ProviderConfigSchema>;
