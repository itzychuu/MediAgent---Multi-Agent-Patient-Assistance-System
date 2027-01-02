import React from "react";
import Link from "next/link";
import { Activity } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-white via-[#ffffff] to-[#9bfeff]/50 text-[var(--ink)]">
      <header className="flex h-16 items-center justify-between px-6 max-w-5xl w-full mx-auto">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 border border-[#9bfeff]">
            <Activity className="h-5 w-5 text-[var(--ink)]" />
          </div>
          <span className="text-lg font-semibold tracking-tight">MediAgent</span>
        </Link>
        <Link
          href="/"
          className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
        >
          Back home
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl border border-[#9bfeff] bg-white/90 p-7 sm:p-8 shadow-[0_20px_50px_-28px_rgba(0,0,0,0.22)] backdrop-blur-md">
          {children}
        </div>
      </main>

      <footer className="py-5 text-center text-xs text-[var(--ink-secondary)] px-4">
        Informational assistance only. Not a replacement for medical care.
      </footer>
    </div>
  );
}
