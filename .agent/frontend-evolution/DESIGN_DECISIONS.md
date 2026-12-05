# DESIGN DECISIONS

- **Breadcrumbs are caller-supplied, not path-derived.** The trail mirrors the real route tree and can include human labels (class + period) a path parser cannot infer. Last item is non-link with `aria-current="page"`.
- **Filter changes use `router.replace`, drill-down uses `Link` (push).** Filters should not spam history; navigation should. This keeps Back/Forward meaningful.
- **Marks detail reuses the class-scoped `/api/faculty/marks` read.** No new endpoint; the student is a client-side filter over data the caller is already authorized to see. The class-scope check is repeated in the UI for a clear no-permission state.
- **Mentee detail reuses gatekeeper state.** Guarantees the detail never disagrees with the cohort list.
- **URL state via `useUrlState` requires a Suspense boundary** (Next.js app-router contract for `useSearchParams`); pages wrap their inner component.
- **No invented data.** Where an endpoint is missing (assignment submissions, note history, single material), the UI says so and records a proposal in `API_GAPS.md`.