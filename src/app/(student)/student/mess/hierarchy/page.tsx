// src/app/(student)/student/mess/hierarchy/page.tsx
//
// Complete mess role hierarchy: who posts what, which meal, and the endpoint
// each role hits. Student-facing reference so they know who to approach and
// what each role is responsible for.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Shield, User, UtensilsCrossed, ChefHat, ClipboardCheck, ScanLine } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const HIERARCHY = [
  {
    role: "Student (hosteller)",
    icon: User,
    tone: "text-action-primary",
    badge: "student",
    actions: [
      { action: "Declare meal preference (VEG/NON_VEG)", endpoint: "POST /api/mess/preference", detail: "Sets will_be_present + primary item for the next active mess day" },
      { action: "Opt out of a meal (rebate)", endpoint: "POST /api/student/meal-opt-out", detail: "Hostel student skips a meal → rebate applied after min consecutive days" },
      { action: "Pick special-event dishes before deadline", endpoint: "POST /api/mess/special-events/:id/interests", detail: "Tick items → kitchen prepares based on final count" },
      { action: "Vote yes/maybe/no on proposed dish", endpoint: "POST /api/mess/interest-polls/:id/vote", detail: "Student vote; poll closes by mess in-charge" },
      { action: "Show dynamic QR at counter", endpoint: "GET /api/mess/my-qr", detail: "Rotating TOTP QR, expires per meal window" },
      { action: "Rate meal (1–5 + comment)", endpoint: "POST /api/mess/reviews", detail: "Satisfaction + areas to improve; can be anonymous" },
    ],
  },
  {
    role: "Mess In-Charge",
    icon: ChefHat,
    tone: "text-action-warning",
    badge: "mess_incharge",
    actions: [
      { action: "Create draft menu items", endpoint: "POST /api/mess/menu-items", detail: "Add items (code, label, category, available)" },
      { action: "Publish weekly menu", endpoint: "POST /api/mess/menu/:id/publish", detail: "Status draft → published; notifies students" },
      { action: "Create special event", endpoint: "POST /api/mess/special-events", detail: "Title, date, meal type, serving window, items, deadline" },
      { action: "Create interest poll", endpoint: "POST /api/mess/interest-polls", detail: "Propose dish, set closes_at, thresholds" },
      { action: "Close poll & decide", endpoint: "POST /api/mess/interest-polls/:id/close", detail: "Finalize decision; kitchen prepares" },
      { action: "Issue mess tokens", endpoint: "POST /api/mess/meal-tokens/:mealDayId", detail: "Token per student per meal (primary + sub-items)" },
      { action: "Check meal counts", endpoint: "GET /api/mess/meal-counts", detail: "Veg/non-veg/no-show counts for kitchen planning" },
      { action: "Track arrivals", endpoint: "GET /api/mess/arrivals", detail: "Live arrival list with served_at + method" },
      { action: "Reconcile servings", endpoint: "POST /api/mess/reconcile", detail: "Match served vs declared preferences" },
    ],
  },
  {
    role: "Mess Staff / Operator",
    icon: ScanLine,
    tone: "text-action-success",
    badge: "operator",
    actions: [
      { action: "Scan student QR at counter", endpoint: "POST /api/mess/serve", detail: "CAS-consume token (race-safe); returns outcome" },
      { action: "Verify special-event token", endpoint: "POST /api/mess/special-events/:id/token/verify", detail: "Redeem special-event token" },
      { action: "Manual override", endpoint: "POST /api/mess/serve (manual_override)", detail: "Staff marks student served manually" },
      { action: "View live serving count", endpoint: "GET /api/mess/live", detail: "Real-time counter display" },
    ],
  },
  {
    role: "Caretaker / Hostel Manager",
    icon: ClipboardCheck,
    tone: "text-action-warning",
    badge: "caretaker / hostel_manager",
    actions: [
      { action: "View meal attendance", endpoint: "GET /api/mess/meal-attendance", detail: "Full meal attendance list for the hostel" },
      { action: "View consumption report", endpoint: "GET /api/mess/consumption", detail: "What was eaten vs planned" },
      { action: "View mess analytics", endpoint: "GET /api/mess/analytics", detail: "Trends, no-shows, consumption" },
      { action: "View mess history", endpoint: "GET /api/mess/history", detail: "Historical meal data" },
    ],
  },
  {
    role: "Admin / Sysadmin",
    icon: Shield,
    tone: "text-action-danger",
    badge: "admin / sysadmin",
    actions: [
      { action: "All mess in-charge actions", endpoint: "POST/GET /api/mess/*", detail: "Full CRUD on menu, events, polls, tokens" },
      { action: "Bulk revoke tokens", endpoint: "POST /api/mess/token/bulk-revoke", detail: "Revoke all tokens for a meal day" },
      { action: "Regenerate token code", endpoint: "POST /api/mess/events/:id/token/:tokenId/regenerate-code", detail: "Re-issue a token code" },
      { action: "Unlock token", endpoint: "POST /api/mess/events/:id/token/:tokenId/unlock", detail: "Unlock a locked token" },
      { action: "Mess reviews export", endpoint: "GET /api/mess/reviews/export", detail: "Export reviews for audit" },
    ],
  },
];

export default function MessHierarchyPage() {
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Mess role hierarchy</h1>
        <p className="text-xs text-text-muted mt-0.5">
          Who posts what, which meal, and the endpoint each role hits. Reference
          for students, staff, and admins.
        </p>
      </div>

      <div className="space-y-4">
        {HIERARCHY.map((tier) => {
          const Icon = tier.icon;
          return (
            <Card key={tier.role} className="min-w-0">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                <div className={`w-8 h-8 rounded-full bg-bg-surface flex items-center justify-center ${tier.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <CardTitle className="text-sm font-medium">{tier.role}</CardTitle>
                </div>
                <Badge variant="offline" dot={false} className="text-[10px]">
                  {tier.badge}
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y divide-border">
                  {tier.actions.map((a) => (
                    <li key={a.action} className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-text-primary">{a.action}</p>
                          <p className="text-[10px] text-text-muted mt-0.5">{a.detail}</p>
                        </div>
                        <code className="text-[10px] font-mono text-action-primary bg-action-primary/10 px-2 py-1 rounded shrink-0">
                          {a.endpoint}
                        </code>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm font-medium">Quick flow — at meal time</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-text-secondary">
          <p>1. <span className="font-medium text-text-primary">Mess In-Charge</span> publishes menu → students see it on <code className="text-[10px]">/student/mess/special</code></p>
          <p>2. <span className="font-medium text-text-primary">Student</span> declares preference (VEG/NON_VEG) + will_be_present → <code className="text-[10px]">POST /api/mess/preference</code></p>
          <p>3. <span className="font-medium text-text-primary">Mess In-Charge</span> checks counts → <code className="text-[10px]">GET /api/mess/meal-counts</code></p>
          <p>4. <span className="font-medium text-text-primary">Student</span> shows dynamic QR at counter → <code className="text-[10px]">/student/mess/token</code></p>
          <p>5. <span className="font-medium text-text-primary">Mess Staff</span> scans QR → <code className="text-[10px]">POST /api/mess/serve</code> (CAS-consume)</p>
          <p>6. <span className="font-medium text-text-primary">Mess In-Charge</span> reconciles → <code className="text-[10px]">POST /api/mess/reconcile</code></p>
          <p>7. <span className="font-medium text-text-primary">Student</span> rates meal → <code className="text-[10px]">POST /api/mess/reviews</code></p>
        </CardContent>
      </Card>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}