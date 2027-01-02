import React from "react";
import Link from "next/link";
import { Clock, LogOut, RefreshCw } from "lucide-react";
import { getCurrentProfile } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { getDashboardForRole } from "@/lib/auth/roles";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function PendingPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.account_status === "active") redirect(getDashboardForRole(profile.role));
  if (profile.account_status === "suspended") redirect("/suspended");

  const isDoctor = profile.role === "doctor";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 bg-gradient-to-br from-white via-[#ffffff] to-[#9bfeff]/50">
      <div className="w-full max-w-md rounded-3xl border border-[#9bfeff] bg-white/95 p-8 shadow-sm text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)]">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-semibold text-[var(--ink)]">Waiting for approval</h1>
        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
          Hi <strong className="text-[var(--ink)]">{profile.full_name}</strong>.{" "}
          {isDoctor
            ? "Your hospital needs to confirm you work there before your doctor account becomes active."
            : "An administrator needs to approve your hospital account before you can continue."}
        </p>
        <p className="text-xs text-[var(--ink-secondary)] rounded-xl border border-[#9bfeff]/25 bg-[#ffffff] px-3 py-2">
          {profile.email}
        </p>
        <div className="flex flex-col gap-2.5 pt-2">
          <Link href={`/${profile.role}`}>
            <Button variant="primary" className="w-full">
              <RefreshCw className="h-4 w-4" />
              Check status
            </Button>
          </Link>
          <Link href="/login">
            <Button variant="outline" className="w-full">
              <LogOut className="h-4 w-4" />
              Back to sign in
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
