import Link from "next/link";
import { LoginForm } from "@/components/shared/LoginForm";
import { Suspense } from "react";
import { BrandLogo } from "@/components/shared/BrandLogo";

export default function CinematicLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-bg-base text-text-muted">
          Loading...
        </div>
      }
    >
      <div className="min-h-[100dvh] w-full grid grid-cols-1 lg:grid-cols-12 bg-bg-base text-text-muted overflow-x-hidden relative">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-emerald-600/10 rounded-full blur-[100px] pointer-events-none" />

        {/* Left Column: Perfectly Centered Hero Logo & Branding */}
        <div className="surface-card hidden lg:flex lg:col-span-7 flex-col justify-between p-8 xl:p-12 relative z-10">
          <div className="flex items-center gap-3">
            <BrandLogo variant="mark" size="sm" motion="cinematic" status="idle" />
            <span className="font-semibold tracking-wide text-text-muted">JNTUH UCEJ Gate Monitor</span>
          </div>

          <div className="flex flex-col items-center justify-center text-center my-auto py-8 px-4">
            <div className="w-56 h-56 sm:w-72 sm:h-72 md:w-80 md:h-80 flex items-center justify-center mx-auto transform hover:scale-105 transition-transform duration-500">
              <BrandLogo variant="mark" size="hero" motion="cinematic" status="idle" className="w-full h-full object-contain" />
            </div>
            <h2 className="mt-6 text-2xl font-bold tracking-tight text-white">JNTUH UCEJ Gate Monitor</h2>
            <p className="mt-1 text-sm text-text-muted max-w-sm">University College of Engineering Jagtial</p>
          </div>

          <div className="text-xs text-text-muted flex items-center justify-between">
            <span>© JNTUH University College of Engineering Jagtial</span>
            <Link href="/bootstrap" prefetch={false} className="text-action-success hover:underline">
              Account Setup
            </Link>
          </div>
        </div>

        {/* Right Column: Clean Aligned Login Card */}
        <div className="col-span-1 lg:col-span-5 flex flex-col items-center justify-start sm:justify-center p-4 sm:p-6 lg:p-12 relative z-10">
          <div className="w-full max-w-md">
            {/* Mobile-only Header with Centered Logo */}
            <div className="lg:hidden mb-3 sm:mb-8 text-center flex flex-col items-center">
              <div className="hidden sm:flex w-20 h-20 items-center justify-center mb-3">
                <BrandLogo variant="mark" size="lg" motion="cinematic" status="idle" className="w-full h-full object-contain" />
              </div>
              <h2 className="text-base sm:text-lg font-semibold text-white">JNTUH UCEJ Gate Monitor</h2>
              <p className="text-xs text-text-muted">Sign in to your dashboard</p>
            </div>

            <div className="surface-card backdrop-blur-2xl bg-bg-surface/55 p-5 sm:p-8 relative overflow-hidden shadow-xl">
              <div className="absolute inset-x-0 top-0 h-[1px] bg-border" />
              <LoginForm title="Sign in to your dashboard" />
            </div>
          </div>
        </div>
      </div>
    </Suspense>
  );
}
