# 04-onboarding/ — per-role onboarding journeys (evidence-assembled)
#
# Authoritative source: src/config/roles/<role>.ts RoleConfig.onboarding.steps[]
# Each step = { target, title, body } — a UI walkthrough script rendered on first
# login for that role. This is the CONCRETE onboarding journey the repo ships.
#
# Files: one per role that has an onboarding block (20 of 29). Roles WITHOUT an
# onboarding block (parent, emo has one, T0 committees, legacy hostel, some exam
# desks) are recorded as "no onboarding script" in 07-gaps/missing-evidence.md.
#
# Completion tracking: STILL absent — no started_at / tutorials_done /
# assessment_result table. The onboarding script runs but there is no persisted
# "did they complete it" record. Recorded in 07-gaps/missing-evidence.md §3.
