# Design System (as-found + target)

Source of truth: `src/app/globals.css` (CSS custom properties) + `src/components/ui/*`
(HeroUI v3 wrappers). Tailwind v4 consumes tokens directly.

## Color tokens (verified)
| Token | Value | Use |
|---|---|---|
| `--color-canvas` | `#F3F4F6` | app background |
| `--color-surface` | `#FFFFFF` | cards/panels |
| `--color-surface-muted` | `#F9FAFB` | elevated/muted |
| `--color-border` | `#C2C8D0` | default border |
| `--color-border-strong` | `#9CA3AF` | emphasis border |
| `--color-text-primary` | `#111827` | primary text |
| `--color-text-secondary` | `#374151` | secondary text |
| `--color-text-muted` | `#5A6472` | muted text |
| `--color-action-primary` | `#111827` | primary action |
| `--color-action-danger` | `#B91C1C` | destructive |
| `--color-action-warning` | `#B45309` | warning |
| `--color-action-success` | `#15803D` | success |
| `--color-action-info` | `#1D4ED8` | info |
| `--color-focus-ring` | `#111827` | focus outline |

Semantic aliases: `--bg-base`, `--bg-surface`, `--bg-elevated`, `--text-*`,
`--border*`, `--action-*`, `--alert-*`, `--unit-a/b/c`, `--focus-ring`.
Legacy short aliases (`--canvas`, `--surface`, `--accent`, `--muted`, …) exist for
shadcn-style consumers; prefer the semantic `--color-*` set for new work.

Entry/exit/leave/day-out badges: `--color-entry-*`, `--color-exit-*`,
`--color-leave-*`, `--color-dayout-*`.

## Radius / spacing / type (verified)
- Radius: `--radius-card: 0.75rem`, `--radius-input: 0.5rem`, `--radius-pill: 9999px`.
- Spacing: `--spacing-card: 1.25rem`.
- Fonts: `--font-sans` (system stack), `--font-mono` (ui-monospace stack).

## Z-index scale (verified)
`base 0 · overlay 20 · sidebar/nav 30 · header 40 · sheet 50 · floating-bot 55 ·
modal 60 · toast 70`.

## Component standards
- Use `src/components/ui/*` wrappers (never raw HeroUI v2 names):
  `modal.tsx`, `drawer.tsx`, `input.tsx`, `button.tsx`, `card.tsx`, `badge.tsx`,
  `select.tsx`, `tabs.tsx`, `skeleton.tsx`, `DataTable.tsx`, `table-hero.tsx`,
  `alert-dialog.tsx`, `popover.tsx`, `tooltip.tsx`, `switch.tsx`, `toast.tsx`.
- HeroUI v3 primitives: `Modal.*`, `Drawer.*`, `Chip` (`color`/`variant` + `Chip.Label`),
  `ListBox`/`ListBoxItem` (capital B, RAC, `onAction`), `Input` is a native input
  (`value`/`onChange`).
- Tokens over hex. No new gradients/shadows unless justified.
- Every control must do something real. No decorative buttons.

## Responsive rules
- Breakpoints: Tailwind defaults (`sm 640`, `md 768`, `lg 1024`, `xl 1280`).
- Mobile 320–430: zero horizontal overflow; tables scroll (`overflow-x-auto` + `min-w`),
  touch targets ≥44px.
- Shells use `h-dvh` (not `h-screen`) for mobile browser chrome.
- Respect `prefers-reduced-motion`.
- Keyboard shortcuts must not fire while typing in input/textarea/select/contentEditable.

## Interaction patterns
- Detail = right-side drawer (desktop) / bottom sheet (mobile), deep-linkable via
  `?item=`/`?tab=`.
- Actions: optimistic where safe, explicit error + retry otherwise; cache
  revalidation after mutation (`useApiResource.refresh()`).
- Loading/empty/error states are required for every data surface.
