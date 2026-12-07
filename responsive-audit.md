# Responsive Audit — UPEE

## Breakpoints in use (Tailwind defaults)
- sm: 640px, md: 768px, lg: 1024px, xl: 1280px, 2xl: 1536px

## Required checks (Phase F)
- 320–375px (small mobile), 390–430px (standard mobile), 768px (tablet), 1024–1440px (laptop), 1440px+ (desktop).
- No horizontal overflow; no clipped content; no overlapping components.
- Readable typography; usable touch targets (≥44px); adaptive navigation (bottom nav on mobile).
- Responsive tables; chart scaling; modal sizing; mobile-friendly forms.

## Known issues
- `100vh` on mobile (R26, 5) → use `dvh`.
- Hardcoded `p-6 space-y-6` (R23, 28) → may not adapt.
- Operator dashboard is explicitly mobile-first (good).
- Student dashboard uses `lg:` breakpoints (good).

## Status
- Not yet systematically verified per-route; to be done with browser automation (available via `browser` tools).
- No manual verification performed in this session beyond static review.
