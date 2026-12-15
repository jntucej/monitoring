// src/components/shared/DrillDownNav.tsx
"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { useAuthStore } from "@/stores/authStore";

interface DrillDownLink {
  href: string;
  label: string;
  icon?: React.ReactNode;
  desc?: string;
}

interface DrillDownNavProps {
  links: DrillDownLink[];
  title?: string;
}

/**
 * Drill-down navigation container.
 * Renders a grid of clickable cards that link to related pages, creating
 * connected navigation paths with visual depth. Each card is a real
 * container (not just a text link) that navigates to the related record.
 *
 * Visibility: authenticated users only. Public / marketing / legal /
 * kiosk / pre-auth pages (home, about, help, support, login, bootstrap,
 * terms, privacy, gate kiosks, record views, circular shares) must not
 * render this widget — it belongs to the in-app role consoles. The check
 * reads the auth store; when `authenticated` is false (or the store has
 * not hydrated yet, so the user is on a public surface) the component
 * returns null.
 */
export function DrillDownNav({ links, title = "Related Pages" }: DrillDownNavProps) {
  const authenticated = useAuthStore((s) => s.authenticated);
  if (!authenticated) return null;
  if (!links || links.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
        {title}
      </h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="group">
            <Card className="min-w-0 cursor-pointer hover:border-action-primary/50 transition-colors h-full">
              <CardContent className="p-3 text-center">
                {link.icon && <div className="mb-1 flex justify-center">{link.icon}</div>}
                <p className="text-xs font-medium text-text-primary group-hover:text-action-primary transition-colors">
                  {link.label}
                </p>
                {link.desc && (
                  <p className="text-[10px] text-text-muted mt-0.5 line-clamp-2">
                    {link.desc}
                  </p>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default DrillDownNav;
