---
name: Gate Monitor
description: Campus gate, hostel, academic, mess, and institutional operations platform for JNTUH CEJ
colors:
  primary: "#111827"
  primary-hover: "#1F2937"
  neutral-bg: "#F3F4F6"
  surface: "#FFFFFF"
  surface-muted: "#F9FAFB"
  border: "#C2C8D0"
  border-strong: "#9CA3AF"
  border-subtle: "#C2C8D0"
  text-primary: "#111827"
  text-secondary: "#374151"
  text-muted: "#5A6472"
  text-muted-strong: "#4A5462"
  danger: "#B91C1C"
  warning: "#B45309"
  success: "#146C32"
  info: "#1D4ED8"
  focus-ring: "#111827"
  entry-bg: "#ECFDF5"
  entry-fg: "#065F46"
  exit-bg: "#FEF2F2"
  exit-fg: "#991B1B"
  alert-critical: "#B91C1C"
  alert-warning: "#B45309"
  alert-success: "#146C32"
  unit-a: "#111827"
  unit-b: "#1D4ED8"
  unit-c: "#B45309"
  sakuga-bg: "#0A1128"
  sakuga-pane: "#0F172A"
  sakuga-gold: "#FBBF24"
  sakuga-mint: "#10B981"
  dark-canvas: "#090D16"
typography:
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  sm:
    fontSize: "12px"
  md:
    fontSize: "14px"
  lg:
    fontSize: "16px"
  xl:
    fontSize: "18px"
  display:
    fontSize: "24px"
    fontWeight: 700
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  scrollbar: "3px"
  sakuga-pane: "1.5rem"
  sakuga-r: "15px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.neutral-bg}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.neutral-bg}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
---

# Design System — Gate Monitor

## 1. Overview
Graphite design language. Restrained, dense, information-rich. Brand lives in precise details, not decoration. Operate mode: scanability and native expectations outrank expression.

## 2. Colors
- **Primary:** `#111827` (near-black) — action-primary, focus-ring, text-primary.
- **Surfaces:** canvas `#F3F4F6`, surface `#FFFFFF`, elevated `#F9FAFB`.
- **Borders:** `#C2C8D0` (default), `#9CA3AF` (strong).
- **Text:** primary `#111827`, secondary `#374151`, muted `#5A6472`.
- **Semantic:** danger `#B91C1C`, warning `#B45309`, success `#146C32`, info `#1D4ED8`.
- **Entry/Exit:** entry-bg `#ECFDF5`/fg `#065F46`; exit-bg `#FEF2F2`/fg `#991B1B`.

## 3. Typography
- Font: Inter, system-ui, sans-serif.
- Scale: sm 12px, md 14px, lg 16px, xl 18px, display 24px.
- Weights: 400 (body), 600 (emphasis), 700 (headings).

## 4. Layout
- Spacing: sm 8px, md 16px, lg 24px, xl 32px.
- Radius: sm 4px, md 6px, lg 8px.
- Dense information layout; cards with 16px padding.

## 5. Elevation & Depth
- Minimal shadows; borders provide separation.
- No glassmorphism or heavy blur (GPU cost avoided).

## 6. Shapes
- Rounded corners: sm 4px, md 6px, lg 8px.
- Buttons: rounded-md (6px).

## 7. Components
- **Button:** variants primary/secondary/danger/ghost/icon; sizes sm/md/lg/xl. Focus ring via `--color-focus-ring`.
- **Modal:** no backdrop-blur (perf). Centered, backdrop overlay.
- **Input/Select:** surface bg, text-primary, border, rounded-md.
- **Table:** dense, border-separated rows.
- **Badge:** semantic color-coded.
- **Card:** surface bg, rounded-md, 16px padding.

## 8. Do's and Don'ts
### Do
- Use graphite tokens exclusively (`bg-bg-surface`, `text-text-primary`, etc.).
- Scope motion to interactive elements only (duration/easing tokens).
- Respect `prefers-reduced-motion`.
- Use shared primitives from `src/components/ui/`.
### Don't
- Don't use HeroUI semantic tokens (`text-foreground`, `bg-primary`, `bg-muted`) — they're dead.
- Don't add blanket `transition: all` on `*` — performance cost.
- Don't fabricate data or mock values in production paths.
- Don't use `@ts-nocheck` on new code (3 canvas dashboards still have it — tracked debt).
