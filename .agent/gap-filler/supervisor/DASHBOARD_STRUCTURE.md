# Dashboard Structure — Supervisor

```
Supervisor Today (/supervisor/home)
├── ShiftBar
├── FocusZone (next escalation/incident)
├── TeamRoster + GateWall
├── HandoverStreak, Scorecard, WinFeed, InsightCard, UpcomingPreview
└── DigitalHandover

Supervisor Command (/supervisor)
└── EscalationsView

Gate Monitoring (/supervisor/gates/*)
├── live — gate-live feed
├── wall — multi-gate grid
├── activity — scan stream
└── monitoring — hardware health

Incident Response (/supervisor/response/*)
├── escalations — EscalationsView
├── exceptions — IncidentsView (exceptions)
└── incidents — IncidentsView (incidents)

Shift (/supervisor/shift/*) — live/handover/history
Team (/supervisor/team/*) — workers/shifts/curfew
Reports, Security, Hierarchy, Profile
```
