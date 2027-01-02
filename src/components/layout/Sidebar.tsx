"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  User,
  LogOut,
  Stethoscope,
  Building2,
  ShieldCheck,
  FileText,
  Brain,
  Search,
  Users,
  Lock,
  Layers,
} from "lucide-react";
import { UserProfile, UserRole } from "@/types";
import { createClient } from "@/lib/supabase/client";

interface SidebarProps {
  user: UserProfile;
  isOpen: boolean;
  onClose: () => void;
}

interface NavItemConfig {
  title: string;
  href: string;
  icon: React.ElementType;
}

export function Sidebar({ user, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (err) {
      console.error("Logout failed", err);
    }
  };

  const getNavItems = (role: UserRole): NavItemConfig[] => {
    switch (role) {
      case "patient":
        return [
          { title: "Home", href: "/patient", icon: LayoutDashboard },
          { title: "Symptom check", href: "/patient/assessment", icon: Stethoscope },
          { title: "Health chat", href: "/patient/guidance", icon: Brain },
          { title: "Records", href: "/patient/medical-records", icon: FileText },
          { title: "Doctors", href: "/patient/doctors", icon: Search },
          { title: "Hospitals", href: "/patient/hospitals", icon: Building2 },
          { title: "Privacy", href: "/patient/privacy", icon: Lock },
        ];
      case "doctor":
        return [
          { title: "Home", href: "/doctor", icon: LayoutDashboard },
          { title: "My profile", href: "/doctor/profile", icon: User },
          { title: "Account", href: "/profile", icon: ShieldCheck },
        ];
      case "hospital":
        return [
          { title: "Home", href: "/hospital", icon: LayoutDashboard },
          { title: "Departments", href: "/hospital/departments", icon: Layers },
          { title: "Doctors", href: "/hospital/doctors", icon: Users },
          { title: "Hospital profile", href: "/hospital/profile", icon: Building2 },
        ];
      case "admin":
        return [
          { title: "Overview", href: "/admin", icon: ShieldCheck },
          { title: "Verifications", href: "/admin#verifications", icon: Building2 },
          { title: "Users", href: "/admin#users", icon: Users },
          { title: "Account", href: "/profile", icon: User },
        ];
      default:
        return [];
    }
  };

  const navItems = getNavItems(user.role);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[var(--ink)]/25 backdrop-blur-sm md:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-16 bottom-0 left-0 z-40 flex w-60 flex-col justify-between border-r border-[#9bfeff] bg-white/90 px-3 py-5 backdrop-blur-md transition-transform duration-200 md:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="space-y-4">
          <div className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#9bfeff]/25 to-white border border-[#9bfeff]">
            <p className="text-[11px] text-[var(--ink-secondary)] capitalize">
              {user.role} workspace
            </p>
            <p className="text-sm font-semibold text-[var(--ink)] truncate">
              {user.full_name}
            </p>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== `/${user.role}` &&
                  !item.href.includes("#") &&
                  pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-gradient-to-r from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)] shadow-sm"
                      : "text-[var(--ink)] hover:bg-[#ffffff] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-[var(--ink)]" : "text-[var(--ink-secondary)]"
                    }`}
                  />
                  <span>{item.title}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#9bfeff]/60">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[#9bfeff]/25 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
