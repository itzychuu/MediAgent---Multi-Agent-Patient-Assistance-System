"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X, User, LogOut, ChevronDown, Activity } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { UserProfile } from "@/types";
import { RoleBadge } from "@/components/ui/Badge";

interface HeaderProps {
  user: UserProfile;
  onMobileMenuToggle?: () => void;
  isMobileMenuOpen?: boolean;
}

export function Header({
  user,
  onMobileMenuToggle,
  isMobileMenuOpen = false,
}: HeaderProps) {
  const router = useRouter();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (error) {
      console.error("Logout error:", error);
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-[#9bfeff] bg-white/85 px-4 md:px-6 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMobileMenuToggle}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#9bfeff] text-[var(--ink)] hover:bg-[#9bfeff]/25 md:hidden cursor-pointer"
          aria-label="Toggle menu"
        >
          {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <Link href={`/${user.role}`} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 border border-[#9bfeff] text-[var(--ink)]">
            <Activity className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-[var(--ink)]">
            MediAgent
          </span>
        </Link>
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className="flex items-center gap-2.5 rounded-xl border border-[#9bfeff] bg-white px-2.5 py-1.5 text-left transition hover:border-[#9bfeff] cursor-pointer"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)] font-semibold text-xs">
            {user.full_name?.charAt(0).toUpperCase() || "U"}
          </div>
          <div className="hidden md:block text-left">
            <p className="text-xs font-semibold text-[var(--ink)] truncate max-w-[140px]">
              {user.full_name}
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)] capitalize">{user.role}</p>
          </div>
          <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" />
        </button>

        {dropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setDropdownOpen(false)}
            />
            <div className="absolute right-0 mt-2 z-50 w-56 rounded-2xl border border-[#9bfeff] bg-white p-2 shadow-lg shadow-[var(--ink)]/10">
              <div className="px-3 py-2 border-b border-[#9bfeff]/25 mb-1">
                <p className="text-xs font-semibold text-[var(--ink)] truncate">
                  {user.full_name}
                </p>
                <p className="text-[11px] text-[var(--ink-secondary)] truncate mb-2">
                  {user.email}
                </p>
                <RoleBadge role={user.role} />
              </div>

              <Link
                href="/profile"
                onClick={() => setDropdownOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[#9bfeff]/25"
              >
                <User className="h-4 w-4 text-[var(--ink-secondary)]" />
                Account settings
              </Link>

              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[#9bfeff]/25 cursor-pointer disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}

export default Header;
