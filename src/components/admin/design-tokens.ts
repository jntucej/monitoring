/* src/components/admin/design-tokens.ts — Semantic token map for the
   System Administrator white enterprise console. Single source of truth
   for status colors, severity levels, and surface roles so colors are
   never scattered arbitrarily across components. */

export const ADMIN_TOKENS = {
  /* Surfaces */
  bg: "sysadmin-bg",
  surface: "sysadmin-surface",
  surfaceMuted: "sysadmin-surface-muted",
  border: "sysadmin-border",
  borderStrong: "sysadmin-border-strong",

  /* Text */
  textPrimary: "sysadmin-text-primary",
  textSecondary: "sysadmin-text-secondary",
  textMuted: "sysadmin-text-muted",

  /* Accent */
  primary: "sysadmin-primary",
  bgPrimary: "sysadmin-bg-primary",

  /* Status -> surface + text + dot */
  status: {
    healthy: { bg: "sysadmin-success-bg", text: "text-sys-success-600", dot: "bg-sys-success-500" },
    degraded: { bg: "sysadmin-warning-bg", text: "text-sys-warning-600", dot: "bg-sys-warning-500" },
    critical: { bg: "sysadmin-critical-bg", text: "text-sys-critical-600", dot: "bg-sys-critical-500" },
    unknown: { bg: "sysadmin-neutral-bg", text: "text-sys-neutral-600", dot: "bg-sys-neutral-400" },
    info: { bg: "sysadmin-info-bg", text: "text-sys-info-600", dot: "bg-sys-info-500" },
  },

  /* Severity -> color */
  severity: {
    critical: "text-sys-critical-600 bg-sys-critical-bg",
    high: "text-sys-critical-600 bg-sys-critical-bg",
    medium: "text-sys-warning-600 bg-sys-warning-bg",
    low: "text-sys-info-600 bg-sys-info-bg",
    info: "text-sys-neutral-600 bg-sys-neutral-bg",
  },
} as const;

export type StatusKey = keyof typeof ADMIN_TOKENS.status;
