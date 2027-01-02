# CEJOS — Phase 4 Accessibility Report

**Target:** WCAG 2.2 AA where applicable.
**Scope:** `/sysadmin/cejos/studio` — nav, command palette, brainstorm canvas,
knowledge graph, architecture topology, control studio, reliability center,
activity timeline, drawers/dialogs.
**Method:** offline static audit + code-level fixes. No browser, no axe-core, no
screen-reader run (offline-only boundary) — those are marked **Not tested**, not
claimed.

---

## 1. Audit findings

### 1.1 Existing strengths (verified in source)

| Property | Where | Status |
|---|---|---|
| `role="dialog"` + `aria-modal` | `StudioCommandPalette` | Present |
| Escape-to-close | `StudioCommandPalette`, drawers | Present |
| ↑/↓/Enter keyboard nav | `StudioCommandPalette` | Present |
| Focus-on-open | `StudioCommandPalette` | Present |
| `prefers-reduced-motion` | `cejos.css` (disables reveal/skeleton/lift) | Present |
| Accessible graph alternative | `MemoryGraph` node list beneath the map | Present |
| Semantic `<nav>` / `<header>` / `<ol>` | `StudioNav`, `ActivityTimeline` | Present |
| `aria-label` on icon-only buttons | palette trigger, assistant, refresh | Present |

### 1.2 Gaps found

| Gap | WCAG | Severity |
|---|---|---|
| Palette lacked a modal focus trap (Tab could escape the dialog) | 2.2 AA (focus order) | **Fixed** |
| Health/verdict chips relied on colour + dot without always pairing a text label in every surface | 1.4.1 (use of colour) | **Fixed** via `StatusChip` |
| Refresh buttons lacked a visible focus ring | 2.4.7 (focus visible) | **Fixed** via `RefreshButton` |
| Async states (loading/empty/error) lacked `role` announcements | 4.1.3 (status messages) | **Fixed** via primitives |

---

## 2. Changes applied

### 2.1 Command palette focus trap (WCAG 2.2 AA)

Added a modal focus-containment effect to `StudioCommandPalette`: while open,
Tab / Shift+Tab cycle within the dialog (`dialogRef`), so focus never escapes to
the page behind the modal. Combined with the existing focus-on-open,
Escape-to-close, and ↑/↓/Enter navigation, the palette is now fully keyboard
operable and contained.

### 2.2 Accessible primitives

`primitives/index.tsx` is accessible by construction:
- `LoadingSkeleton` → `role="status"` + `aria-label="Loading"`.
- `ErrorState` → `role="alert"`.
- `RefreshButton` → `focus-visible:outline` ring + `aria-busy`.
- `StatusChip` → pairs a **text label** with the coloured dot, so health/verdict
  is never communicated by colour alone (WCAG 1.4.1).
- Decorative icons → `aria-hidden`.

### 2.3 Reliability + Activity migration

Both Phase 3 workspaces now render through the accessible primitives, replacing
hand-rolled markup that lacked focus rings and status roles.

---

## 3. Colour-independence check

Health and relationship status is conveyed by **text + shape + colour**:
- `StatusChip` always renders the label ("Healthy" / "Degraded" / …) next to the
  dot.
- `FreshnessPill` renders "live" / "stale" / "no data" text.
- MemoryGraph node kinds (knowledge / document / gap) use distinct labels and
  the node list beneath the map is text-readable.

No surface relies on colour alone to communicate health or relationship type.

---

## 4. Keyboard interaction matrix (palette)

| Key | Behaviour |
|---|---|
| Cmd/Ctrl+K | toggle palette |
| Escape | close |
| ↑ / ↓ | move active destination (wraps) |
| Enter | open active destination |
| Tab / Shift+Tab | cycle within dialog (focus trap) |

---

## 5. Not tested (offline boundary — explicitly, per execution-integrity rule)

| Item | Reason |
|---|---|
| axe-core automated scan | no a11y tooling configured for this region |
| Real screen-reader run (NVDA/VoiceOver) | no browser/OS a11y harness offline |
| Browser keyboard walkthrough | no browser under the offline-only boundary |
| Contrast-ratio measurement of every text token | no measurement tooling offline; tokens follow the existing cejos.css light-surface palette (already contrast-repaired per the `data-cejos-theme="light"` rules in cejos.css) |

These are marked **Not tested**, not claimed as passed.

---

## 6. Residual risks

1. The brainstorm canvas (React Flow-style custom canvas) and Control Studio 3D
   SVG views are complex; their full keyboard operability was **not**
   re-verified offline. They retain their pre-existing aria coverage
   (BrainstormCanvas has 20 aria/role attributes).
2. Focus-trap correctness under screen readers should be confirmed once a browser
   harness is available.
