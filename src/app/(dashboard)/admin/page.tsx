import React from "react";
import Link from "next/link";
import { ShieldAlert, User } from "lucide-react";
import { requireAdmin } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { AdminUserTable } from "@/components/dashboard/AdminUserTable";
import { AdminVerificationPanel } from "@/components/discovery/AdminVerificationPanel";
import { getAdminVerificationQueueAction } from "@/lib/discovery/discovery-actions";
import { UserProfile } from "@/types";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const currentAdmin = await requireAdmin();
  const supabase = await createClient();

  const [{ data: profiles, error: queryError }, verificationRes] =
    await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      getAdminVerificationQueueAction(),
    ]);

  const allUsers: UserProfile[] = (profiles as UserProfile[]) || [];
  const pendingCount = allUsers.filter((u) => u.account_status === "pending").length;
  const doctorCount = allUsers.filter((u) => u.role === "doctor").length;
  const hospitalCount = allUsers.filter((u) => u.role === "hospital").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)]">
            Admin overview
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Approve hospital accounts and verify provider profiles.
          </p>
        </div>
        <Link href="/profile">
          <Button variant="outline">
            <User className="h-4 w-4" />
            <span>Account</span>
          </Button>
        </Link>
      </div>

      {queryError && (
        <div className="rounded-xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 flex items-center gap-2 text-xs text-[var(--ink)]">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{queryError.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Pending accounts</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">{pendingCount}</p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Doctors</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">{doctorCount}</p>
        </div>
        <div className="rounded-2xl border border-[#9bfeff] bg-white/90 p-5">
          <p className="text-xs text-[var(--ink-secondary)]">Hospitals</p>
          <p className="text-2xl font-semibold text-[var(--ink)] mt-1">{hospitalCount}</p>
        </div>
      </div>

      <section id="verifications" className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Provider verification
        </h2>
        {!verificationRes.success ? (
          <div className="rounded-xl border border-dashed border-[#9bfeff] bg-[#9bfeff]/20 p-4 text-xs text-[var(--ink)]">
            {verificationRes.error}
          </div>
        ) : (
          <AdminVerificationPanel initialItems={verificationRes.data || []} />
        )}
      </section>

      <section id="users" className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink)]">Users</h2>
        <AdminUserTable initialUsers={allUsers} currentAdminId={currentAdmin.id} />
      </section>
    </div>
  );
}
