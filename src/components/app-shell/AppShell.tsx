"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  label: string;
  href: string;
  icon?: string;
  badge?: number;
}

interface AppShellProps {
  children: React.ReactNode;
  roleTitle?: string;
  navItems?: NavItem[];
}

export function AppShell({ children, roleTitle = "Gate Monitor", navItems = [] }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="h-dvh flex overflow-hidden bg-slate-100 text-slate-900 font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 bg-[#14243A] text-slate-100 border-r border-slate-800 shrink-0">
        <div className="px-4 py-4 border-b border-slate-700/60">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-bold text-lg tracking-tight text-white">{roleTitle}</h1>
              <p className="text-xs text-slate-400">UCEJ Secure Operations</p>
            </div>
            <span className="px-2 py-0.5 text-[10px] font-semibold bg-teal-500/20 text-teal-300 rounded-full border border-teal-500/30">
              Live
            </span>
          </div>
          <nav aria-label="Student hub sections" className="mt-4 flex gap-1.5">
            {navItems.slice(0, 4).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                  pathname === item.href
                    ? "bg-teal-500/25 text-teal-200"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-800 text-white shadow-sm border-l-4 border-teal-400"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-xs bg-rose-500 text-white rounded-full font-bold">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-700/60 text-xs text-slate-400 flex items-center justify-between">
          <span>Role Bindings active</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Top Header */}
        <header className="lg:hidden h-14 bg-[#14243A] text-white flex items-center justify-between px-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 focus:outline-none"
              aria-label="Toggle Menu"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
            <span className="font-bold text-base truncate">{roleTitle}</span>
          </div>
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-teal-500/20 text-teal-300 rounded-full">
            Live
          </span>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-6 pb-20 lg:pb-6 bg-bg-base">
          <div className="mx-auto max-w-4xl">{children}</div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-14 bg-white border-t border-slate-200 flex items-center justify-around px-2 pb-[env(safe-area-inset-bottom)] z-40 shadow-lg">
          {navItems.slice(0, 4).map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center flex-1 h-full text-xs font-medium transition-colors ${
                  active ? "text-teal-600 font-semibold" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className="truncate max-w-[70px]">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Mobile Drawer Navigation Overlay */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 bg-[#14243A] text-slate-100 flex flex-col h-full shadow-2xl z-10">
            <div className="p-4 border-b border-slate-700 flex items-center justify-between">
              <h2 className="font-bold text-lg text-white">{roleTitle}</h2>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    pathname === item.href ? "bg-slate-800 text-white font-semibold" : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
