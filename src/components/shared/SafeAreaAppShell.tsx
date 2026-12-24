"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { useGlass } from "@/context/GlassContext";
import { DynamicHeader } from "./DynamicHeader";
import { NetworkStatusBanner } from "./NetworkStatusBanner";
import { Sidebar } from "./Sidebar";
import { FloatingOrbs } from "./FloatingOrbs";
import { AppLoadingScreen } from "./AppLoadingScreen";

interface SafeAreaAppShellProps {
  children: React.ReactNode;
}

export function SafeAreaAppShell({ children }: SafeAreaAppShellProps) {
  // The loading screen covers the app while the auth store hydrates.
  // `_hasHydrated` becomes true after ClientProviders' checkSession() completes.
  const { _hasHydrated } = useAuthStore();
  const { authenticated } = useAuthStore();

  // Auth shell + global loading overlay (first paint + route transition)

  const { isSidebarCollapsed } = useUIStore();
  const { performanceTier } = useGlass();
  const pathname = usePathname();

  // Toggle .enable-glass class on <html> based on performanceTier
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (performanceTier === "legacy" || performanceTier === "emergency") {
      document.documentElement.classList.remove("enable-glass");
    } else {
      document.documentElement.classList.add("enable-glass");
    }
  }, [performanceTier]);

  // The home page (/) is a public marketing surface: it streams in fast with a
  // lean SSR shell and does not need the auth-hydration gate. Skip the global
  // AppLoadingScreen there so opening the portal lands on content, not on a
  // full-screen "Loading…" overlay. Guarded/role consoles keep the screen.
  const isHome = pathname === "/" || pathname === "";
  const isLogin = pathname?.startsWith("/login");

  // Standalone console routes own their full-screen shell (their own sidebar +
  // header via the route layout). The shared nav chrome (global Sidebar +
  // DynamicHeader + bottom tabs) is hidden for these so it never double-renders
  // over the console's own shell. Both /sysadmin and /admin are full consoles
  // with their own manifest-driven sidebar; everything else uses the shared
  // SafeAreaAppShell navigation.
  const STANDALONE_CONSOLE_ROOTS = [
    "/admin",
    "/sysadmin",
    "/operator",
    "/gate",
    "/student",
    "/guardian",
    "/caretaker",
    "/deputy-warden",
    "/hostel-manager",
    "/oie",
    "/faculty",
    "/staff",
    "/emo",
    "/principal",
    "/vice-principal",
    "/supervisor",
    "/mess",
    "/exam-branch",
    "/exam/superintendent",
    "/visitor",
    "/worker",
    "/hod",
  ] as const;

  const isStandaloneConsole =
    pathname !== null &&
    STANDALONE_CONSOLE_ROOTS.some(
      (root) => pathname === root || pathname.startsWith(`${root}/`),
    );

  const showNav = _hasHydrated && authenticated && !isStandaloneConsole && !isHome;

  // Full-bleed surfaces own their entire width: standalone consoles (manifest
  // sidebars) and the public home page. Home is an edge-to-edge Archway
  // surface — the padded max-w-7xl box would leave a themed band around it and
  // force the page to fight the shell with negative margins.
  const isFullBleed = isStandaloneConsole || isHome;

  return (
    <div
      className={`relative min-h-[100dvh] flex flex-col antialiased selection:bg-action-primary selection:text-white pt-safe pb-safe pl-safe pr-safe ${
        // Home + login paint the landing's light "Graphite" canvas. The
        // [data-home] / [data-login-light] token blocks in globals.css are
        // light (#F3F4F6 canvas, #111827 ink) and every section surface sits
        // inside this div. A themed `bg-bg-base` / `text-text-primary` here
        // resolves to the per-user console theme (often a dark navy canvas),
        // which shows through behind the transparent hero/section areas and
        // at the overscroll edges — dark ink text on a dark canvas. Hardcode
        // the landing canvas so it matches `html:has([data-home]) body`.
        isHome
          ? "bg-white text-[#111827]"
          : isLogin
            ? "bg-[#F3F4F6] text-[#111827]"
            : "bg-bg-base text-text-primary"
      }`}
    >
      {/* Global loading overlay — covers the entire shell until auth hydrates.
          Suppressed on the home page so / lands on content, not a loader. */}
      {!isHome && !isLogin && <AppLoadingScreen />}
      {/* Ambient Desktop Mouse-Parallax Orbs — skipped on / and /login */}
      {!isHome && !isLogin && <FloatingOrbs />}

      {/* Network & Offline Status Bar */}
      <NetworkStatusBanner />

      {/* Unified Responsive Navigation (Desktop Sidebar + Mobile Drawer + Bottom Tabs) */}
      {showNav && <Sidebar />}

      <div
        className={`flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-hidden transition-all duration-300 ${
          showNav ? (isSidebarCollapsed ? "md:pl-16" : "md:pl-64") : ""
        }`}
      >
        {/* Main Content Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          {showNav && <DynamicHeader />}

          <main
            id="main-content"
            tabIndex={-1}
            className={
              isFullBleed
                ? "flex-1 w-full min-w-0"
                : "flex-1 p-3 sm:p-5 md:p-6 pb-24 md:pb-6 max-w-7xl mx-auto w-full min-w-0"
            }
          >

            <AnimatePresence mode="wait">
              <motion.div
                key={pathname || "page"}
                initial={isHome ? { opacity: 1, y: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.12, ease: "easeOut" }}
                className="w-full min-w-0 flex flex-col"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  );
}


