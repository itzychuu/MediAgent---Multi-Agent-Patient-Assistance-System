import React from "react";
import Link from "next/link";
import { AlertOctagon, LogOut } from "lucide-react";
import { getCurrentProfile } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function SuspendedPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.account_status === "active") redirect(`/${profile.role}`);
  if (profile.account_status === "pending") redirect("/pending");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 bg-gradient-to-br from-white via-[#ffffff] to-[#9bfeff]/50">
      <div className="w-full max-w-md rounded-3xl border border-[var(--ink)]/60 bg-white/95 p-8 shadow-sm text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9bfeff]/25 text-[var(--ink)]">
          <AlertOctagon className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-semibold text-[var(--ink)]">Account suspended</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          {profile.full_name}, your account is currently restricted. Contact an administrator for help.
        </p>
        <Link href="/login" className="block pt-2">
          <Button variant="outline" className="w-full">
            <LogOut className="h-4 w-4" />
            Back to sign in
          </Button>
        </Link>
      </div>
    </div>
  );
}
