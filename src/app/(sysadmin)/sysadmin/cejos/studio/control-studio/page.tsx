"use client";

import { Suspense } from "react";
import { Boxes } from "lucide-react";
import { ControlStudio } from "@/components/sysadmin/control-studio/ControlStudio";

export default function StudioControlPage() {
  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <header className="mb-5 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-500 text-white shadow-[0_10px_22px_-12px_rgba(79,70,229,0.8)]">
            <Boxes className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Control Studio
            </h1>
            <p className="text-xs text-slate-500">
              Six control surfaces hydrated directly from live reader APIs.
            </p>
          </div>
        </header>

        {/* ControlStudio reads ?view= via useSearchParams, which needs a
            Suspense boundary during static prerender. */}
        <Suspense fallback={<div className="studio-skeleton h-64 rounded-2xl" />}>
          <ControlStudio />
        </Suspense>
      </div>
    </div>
  );
}
