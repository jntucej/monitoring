// src/app/not-found.tsx
// Gate Monitor Global 404 — Interactive Aquarium ("This page sank")
// Renders the immersive aquatic aquarium simulation whenever any route gives a 404.
//
// The wrapper is a fixed, full-viewport dark layer so the aquarium fills the
// whole screen in every theme — no app-background (white in light mode) shows
// around the edges.

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import Aquarium404 from "@/components/shared/Aquarium404";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Page Not Found · Gate Monitor" };

export default function GlobalNotFound() {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#070B14]">
      <Aquarium404 homeHref="/" />
    </div>
  );
}
