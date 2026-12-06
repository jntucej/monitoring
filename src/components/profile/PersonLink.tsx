// src/components/profile/PersonLink.tsx
//
// Shared component: renders a person's name as a clickable link to their
// universal profile preview. Uses the stable user ID, never a display-name
// string, so the link is durable across renames.
//
// Usage:
//   <PersonLink userId={person.id} name={person.name} role={person.role} />

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function PersonLink({
  userId,
  name,
  role,
  className = "",
}: {
  userId: string;
  name: string;
  role?: string;
  className?: string;
}) {
  return (
    <Link
      href={`/profile/${encodeURIComponent(userId)}`}
      className={`group inline-flex items-center gap-1 text-text-primary hover:text-action-primary transition-colors ${className}`}
      title={`Open ${name}'s profile`}
    >
      <span className="truncate">{name}</span>
      {role && (
        <span className="shrink-0 text-[9px] uppercase tracking-wide text-text-muted group-hover:text-action-muted">
          {role}
        </span>
      )}
      <ArrowUpRight className="h-3 w-3 shrink-0 text-text-muted/50 group-hover:text-action-primary" />
    </Link>
  );
}
