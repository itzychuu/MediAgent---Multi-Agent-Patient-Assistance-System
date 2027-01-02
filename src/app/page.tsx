import React from "react";
import Link from "next/link";
import { Activity, ArrowRight, User, Stethoscope, Building2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-white via-[#ffffff] to-[#9bfeff]/50 text-[var(--ink)]">
      <header className="sticky top-0 z-40 border-b border-[#9bfeff] bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 border border-[#9bfeff]">
              <Activity className="h-5 w-5 text-[var(--ink)]" />
            </div>
            <span className="text-lg font-semibold tracking-tight">MediAgent</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link href="/register">
              <Button variant="primary" size="sm">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto max-w-5xl w-full px-5 py-16 md:py-24 flex flex-col items-center justify-center text-center gap-14">
        <div className="space-y-5 max-w-2xl">
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-tight">
            Simple healthcare help for patients, doctors, and hospitals.
          </h1>
          <p className="text-base text-[var(--ink-secondary)] leading-relaxed">
            Check symptoms, ask health questions, store medical records, and see which doctors are on duty right now.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link href="/register">
              <Button size="lg" variant="primary">
                <span>Create account</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline">
                Sign in
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full text-left">
          <div className="rounded-2xl border border-[#9bfeff] bg-white/85 p-6 space-y-2 shadow-[0_12px_30px_-20px_rgba(0,0,0,0.2)]">
            <User className="h-5 w-5 text-[var(--ink-secondary)]" />
            <h2 className="text-base font-semibold">Patients</h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Symptom check, health chat, private records, and active doctor search.
            </p>
          </div>
          <div className="rounded-2xl border border-[#9bfeff] bg-white/85 p-6 space-y-2 shadow-[0_12px_30px_-20px_rgba(0,0,0,0.2)]">
            <Stethoscope className="h-5 w-5 text-[var(--ink-secondary)]" />
            <h2 className="text-base font-semibold">Doctors</h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Confirm shift attendance with your hospital and view shared records.
            </p>
          </div>
          <div className="rounded-2xl border border-[#9bfeff] bg-white/85 p-6 space-y-2 shadow-[0_12px_30px_-20px_rgba(0,0,0,0.2)]">
            <Building2 className="h-5 w-5 text-[var(--ink-secondary)]" />
            <h2 className="text-base font-semibold">Hospitals</h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Manage departments, approve doctors, and verify daily duty check-ins.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#9bfeff] bg-white/60 py-5 px-5 text-center text-xs text-[var(--ink-secondary)]">
        MediAgent provides informational assistance only and does not replace a doctor or emergency services.
      </footer>
    </div>
  );
}
