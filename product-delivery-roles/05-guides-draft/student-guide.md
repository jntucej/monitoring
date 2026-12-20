# DRAFT — Student Instruction Guide
> DRAFT, evidence-assembled from `01-roles/student.yaml` + `03-actions/student-actions.md`.

## What you are
An enrolled student at JNTUH CEJ. Two personas drive your screen: **day scholar** (class focus, auto-approved day-out) and **hosteller** (curfew focus, outpass with approvals + a 4/month quota).

## Your dashboard
- Day scholar → today's classes + attendance %.
- Hosteller → curfew countdown + your active hostel pass.

## Requesting a pass
1. Go to `/student/permissions/new`. Pick the pass type (Late Arrival / Early Leave / Outpass / Medical Leave).
2. Destination, reason, dates.
3. Submit → `POST /api/passes`.
   - **Day scholar:** day-out / early / late are **auto-approved**.
   - **Hosteller outpass:** parent consent + hostel chain (caretaker → deputy warden → hostel manager → principal). **4/month.**
4. Track it at `/student/request-tracking` or `/student/passes/[ticket]` (approval chain + your QR to show the gate).

## Everyday views
- Attendance (aggregate + per-subject + calendar), marks, assignments, exams.
- Fees, scholarships, library.
- Mess: dynamic rotating QR token (`/student/mess/qr`), monthly bill + rebate, special feasts, meal opt-out.

## Safety
- `/student/sos` → immediate alert to on-duty security.
- `/student/complaints` → file a grievance (attachments + cosigners); follow the resolver timeline.
- `/student/anti-ragging` → dedicated safety channel.

## Your digital identity
- `/student/id` (digital ID) + `/student/qr` (QR badge / mess token tabs) for gate + mess verification.

## What you cannot do
- See other students' data (data isolation). Approve anything. Change gate config.

## What you must know
- Outpass quota (hosteller) = 4/month; your parent's acknowledgement is a required link in the gate chain for hostel leave.
- Curfew breach / overstay shows on your dashboard.
