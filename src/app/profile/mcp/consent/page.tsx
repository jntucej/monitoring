"use client";

import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "lucide-react";

export default function OAuthConsentPage() {
  const params = useSearchParams();
  const authorizeUrl = `/api/oauth/authorize?${params.toString()}`;

  return (
    <AuthGuard>
      <div className="max-w-lg mx-auto p-6 space-y-4">
        <div className="rounded border p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Connect AI agent</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            This agent will request read-only access to your CEJOS data. It cannot write or modify records.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => window.location.assign(authorizeUrl)}>Grant access</Button>
          <Button variant="secondary" onClick={() => window.location.assign("/profile/mcp")}>Cancel</Button>
        </div>
      </div>
    </AuthGuard>
  );
}