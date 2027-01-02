"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, LogIn, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { getDashboardForRole } from "@/lib/auth/roles";
import { UserProfile } from "@/types";

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get("redirect");
  const urlError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(urlError || null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter both your email and password.");
      return;
    }

    try {
      setLoading(true);
      const supabase = createClient();

      const { data: authData, error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (authError) {
        if (authError.message.toLowerCase().includes("invalid login credentials")) {
          setError("Incorrect email or password.");
        } else if (authError.message.toLowerCase().includes("email not confirmed")) {
          setError("Please verify your email first.");
        } else {
          setError(authError.message);
        }
        setLoading(false);
        return;
      }

      if (!authData.user) {
        setError("Could not start session. Try again.");
        setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, account_status")
        .eq("id", authData.user.id)
        .single();

      if (profileError || !profile) {
        const rawRole = (authData.user.user_metadata?.role as string) || "patient";
        const sanitizedRole = ["patient", "doctor", "hospital"].includes(rawRole)
          ? (rawRole as UserProfile["role"])
          : "patient";
        router.push(
          sanitizedRole === "doctor" || sanitizedRole === "hospital"
            ? "/pending"
            : getDashboardForRole(sanitizedRole)
        );
        router.refresh();
        return;
      }

      if (profile.account_status === "suspended") {
        router.push("/suspended");
        router.refresh();
        return;
      }
      if (profile.account_status === "pending") {
        router.push("/pending");
        router.refresh();
        return;
      }

      if (redirectPath && redirectPath.startsWith(`/${profile.role}`)) {
        router.push(redirectPath);
      } else {
        router.push(getDashboardForRole(profile.role as UserProfile["role"]));
      }
      router.refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Sign-in failed.";
      setError(
        message.toLowerCase().includes("failed to fetch")
          ? "Cannot reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL in .env.local and restart the dev server."
          : message
      );
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-3 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      <Input
        label="Email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={loading}
        required
      />

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-xs font-medium text-[var(--ink)]">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Your password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            required
            className="w-full rounded-xl border border-[#9bfeff] bg-white px-3.5 py-2.5 pr-10 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[#9bfeff]"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <Button type="submit" variant="primary" className="w-full" isLoading={loading}>
        <LogIn className="h-4 w-4" />
        Sign in
      </Button>

      <p className="text-center text-xs text-[var(--ink-secondary)] pt-1">
        New here?{" "}
        <Link href="/register" className="font-semibold text-[var(--ink-secondary)] underline underline-offset-4">
          Create account
        </Link>
      </p>
    </form>
  );
}
