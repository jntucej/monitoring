"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { LogOut, User, FileText, History, Home, Loader2 } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";

export function VisitorNav() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logoutStore = useAuthStore((s) => s.logout);
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    } finally {
      try {
        if (typeof logoutStore === "function") logoutStore();
      } catch {}
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("token");
        window.localStorage.removeItem("access_token");
        window.localStorage.removeItem("refresh_token");
        window.sessionStorage.clear();
      }
      router.push("/login");
      setSigningOut(false);
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-bg-surface px-4 py-2">
      <nav className="flex flex-wrap items-center gap-1.5" aria-label="Visitor navigation">
        <Link href="/visitor" className="text-xs font-medium text-text-secondary hover:text-action-primary">Home</Link>
        <Link href="/visitor/profile" className="text-xs font-medium text-text-secondary hover:text-action-primary">Profile</Link>
        <Link href="/visitor/visit-details" className="text-xs font-medium text-text-secondary hover:text-action-primary">Visit Details</Link>
        <Link href="/visitor/history" className="text-xs font-medium text-text-secondary hover:text-action-primary">History</Link>
        <Link href="/visitor/checkin-out" className="text-xs font-medium text-text-secondary hover:text-action-primary">Check In/Out</Link>
      </nav>
      <div className="flex items-center gap-2">
        {user?.name && <span className="text-xs text-text-muted">{user.name}</span>}
        <button
          type="button"
          onClick={handleLogout}
          disabled={signingOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1 text-xs font-medium text-text-secondary hover:bg-bg-elevated disabled:opacity-50"
        >
          {signingOut ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
          Logout
        </button>
      </div>
    </header>
  );
}
EOF
echo done