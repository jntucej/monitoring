# Standard Record Page & Role-Aware Actions

## Goal
Every record/event in the system gets ONE standard, shareable page that shows
the full record to anyone who may view it, and exposes manage-actions only to
the roles/owners who are actually allowed to perform them.

## How it works (no per-entity page sprawl)
- **One route** serves every type: `/record/[type]/[id]`
  - `src/app/record/[type]/[id]/page.tsx`
- **Presentational shell**: `src/components/records/RecordShell.tsx`
  (RecordShell + recordHref + parseRecordRef).
- **Action model (the single source of truth for "who can do what")**:
  `src/lib/record-access.ts`
  - `actionsFor(type, record, { role, userId })` → only the actions whose
    `can()` passes (tier + ownership).
  - `viewTierFor(type)` → minimum tier to view the body.
  - `recordHref(type, id)` → canonical deep-link.
  Uses `getRoleTier` from `@/lib/alert-hierarchy`.

## What renders where
- **Body**: type-specific. `user` → presence + in/out + shift roster (from
  `/api/admin/people/:id`). Other types → canonical source when available,
  placeholder record otherwise (never fabricated).
- **Actions**: buttons in the header, destructive ones confirm(). Each action
  calls its endpoint; the SERVER re-enforces authorization (the UI only decides
  what to offer).

## Wired-in entry points (so a record is reachable everywhere)
- Staff roster (`?view=staff`): name → `/record/user/:id` (quick drawer still
  available inline).
- Principal dashboard decision: "Open profile →" → `/record/user/:requesterId`.
- Departments branch roster: rows → quick drawer (and can be linked here).

## RBAC note
Read access on `/api/admin/people/:id` includes `principal` (Data Owner).
Action buttons are additionally filtered client-side by tier/ownership, but the
authoritative check remains on each action endpoint server-side.

## Known gaps (not blocking, flagged)
- No live BFF yet for record types: permission, pass, incident, maintenance,
  integration, webhook, notification, feature_flag, shift, department. They
  render a placeholder body until a fetcher is added to `fetchRecord()`.
- `POST /api/admin/shifts` write endpoint not yet added (read-only roster now).
