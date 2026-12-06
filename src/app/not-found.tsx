// src/app/not-found.tsx
// Gate Monitor Global 404 — Interactive Aquarium ("This page sank")
// Renders the immersive aquatic aquarium simulation whenever any route gives a 404.

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import Aquarium404 from "@/components/shared/Aquarium404";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Page Not Found · Gate Monitor" };

export default function GlobalNotFound() {
  return <Aquarium404 homeHref="/" onNavigateHome={() => { window.location.href = "/"; }} />;
}
