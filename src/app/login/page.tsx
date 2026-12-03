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
        <div className="absolute top-1/4 left-1/4 w128 h128 bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w112 h112 bg-emerald-600/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="surface-card hidden lg:flex lg:col-span-7 flex-col justify-between p-12 relative z-10">
          <div className="flex items-center gap-3">
            <BrandLogo variant="mark" size="sm" motion="cinematic" status="idle" className="shrink-0" />
            <span className="font-semibold tracking-wide text-text-muted">JNTUH UCEJ Gate Monitor</span>
          </div>

          {/* Centered large prominent logo taking up the space */}
          <div className="flex flex-col items-center justify-center my-auto py-12">
            <div className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 flex items-center justify-center transform hover:scale-105 transition-transform duration-500">
              <BrandLogo variant="mark" size="hero" motion="cinematic" status="idle" className="w-full h-full object-contain" />
            </div>
            <h2 className="mt-8 text-2xl font-bold tracking-tight text-white">JNTUH UCEJ Gate Monitor</h2>
            <p className="mt-1 text-sm text-text-muted">University College of Engineering Jagtial</p>
          </div>

          <div className="text-xs text-text-muted flex items-center justify-between">
            <span>© JNTUH University College of Engineering Jagtial</span>
            <Link href="/bootstrap" prefetch={false} className="text-action-success hover:underline">
              Account Setup
            </Link>
          </div>
        </div>

        <div className="col-span-1 lg:col-span-5 flex flex-col items-center justify-center p-6 sm:p-12 relative z-10">
          <div className="w-full max-w-md">
            <div className="mb-8 text-center">
              <div className="flex justify-center mb-3">
                <BrandLogo variant="mark" size="lg" motion="cinematic" status="idle" className="w-16 h-16 object-contain" />
              </div>
              <h2 className="text-lg font-semibold text-white">JNTUH UCEJ Gate Monitor</h2>
              <p className="text-xs text-text-muted">Sign in to your dashboard</p>
            </div>

            <div className="surface-card backdrop-blur-2xl bg-bg-surface/55 p-8 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-[1px] bg-border" />
              <LoginForm
                title="Welcome Back"
                subtitle="Enter your credentials to access your console."
              />
            </div>
          </div>
        </div>
      </div>
    </Suspense>
  );
}
