"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  User,
  Stethoscope,
  Building2,
  Eye,
  EyeOff,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { getDashboardForRole } from "@/lib/auth/roles";

type RegisterRole = "patient" | "doctor" | "hospital";

interface RegisterFormProps {
  hospitals?: Array<{ id: string; hospital_name: string; city?: string | null }>;
}

export default function RegisterForm({ hospitals = [] }: RegisterFormProps) {
  const router = useRouter();

  const [role, setRole] = useState<RegisterRole>("patient");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [hospitalId, setHospitalId] = useState(hospitals[0]?.id || "");
  const [department, setDepartment] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!fullName.trim()) errors.fullName = "Required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email.";
    }
    if (role === "doctor" && hospitals.length > 0 && !hospitalId) {
      errors.hospitalId = "Select the hospital you work for.";
    }
    if (password.length < 8) {
      errors.password = "Use at least 8 characters.";
    } else if (!/[A-Za-z]/.test(password) || !/[0-9!@#$%^&*]/.test(password)) {
      errors.password = "Include a letter and a number or symbol.";
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setApiError(null);
    setSuccessMessage(null);
    if (!validate()) return;

    try {
      setLoading(true);
      const supabase = createClient();

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role,
            ...(role === "doctor" && hospitalId ? { hospital_id: hospitalId } : {}),
            ...(role === "doctor" && department.trim()
              ? { department: department.trim() }
              : {}),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        setApiError(error.message);
        setLoading(false);
        return;
      }

      if (data.session) {
        router.push(
          role === "doctor" || role === "hospital"
            ? "/pending"
            : getDashboardForRole(role)
        );
        router.refresh();
      } else {
        setSuccessMessage(
          role === "doctor"
            ? `Verification link sent to ${email.trim()}. After confirming your email, your selected hospital will review and activate your doctor account.`
            : `Verification link sent to ${email.trim()}. Open the link to sign in.`
        );
        setLoading(false);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Registration failed.";
      setApiError(
        message.toLowerCase().includes("failed to fetch")
          ? "Cannot reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL in .env.local and restart the dev server."
          : message
      );
      setLoading(false);
    }
  };

  if (successMessage) {
    return (
      <div className="text-center space-y-4 py-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--ink)]">Check your email</h2>
        <p className="text-sm text-[var(--ink-secondary)]">{successMessage}</p>
        <Link href="/login" className="block pt-2">
          <Button variant="primary" className="w-full">Go to sign in</Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-3 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{apiError}</p>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { id: "patient", label: "Patient", Icon: User },
            { id: "doctor", label: "Doctor", Icon: Stethoscope },
            { id: "hospital", label: "Hospital", Icon: Building2 },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setRole(id)}
            className={`flex flex-col items-center justify-center rounded-xl border p-3 text-xs font-medium transition cursor-pointer ${
              role === id
                ? "border-[#9bfeff] bg-gradient-to-b from-[#9bfeff] to-[#9bfeff]/30 text-[var(--ink)]"
                : "border-[#9bfeff] bg-white text-[var(--ink-secondary)] hover:bg-[#ffffff]"
            }`}
          >
            <Icon className="h-4 w-4 mb-1 text-[var(--ink-secondary)]" />
            {label}
          </button>
        ))}
      </div>

      {role === "doctor" && (
        <div className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-3 text-xs text-[var(--ink)] space-y-2.5">
          <p>Your chosen hospital confirms your doctor account.</p>
          {hospitals.length > 0 ? (
            <div className="space-y-1">
              <label htmlFor="hospital-select" className="block font-medium text-[var(--ink)]">
                Hospital you work for
              </label>
              <select
                id="hospital-select"
                value={hospitalId}
                onChange={(e) => setHospitalId(e.target.value)}
                required
                className="w-full rounded-xl border border-[#9bfeff] bg-white px-3 py-2 text-sm text-[var(--ink)]"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.hospital_name}
                    {h.city ? ` (${h.city})` : ""}
                  </option>
                ))}
              </select>
              {formErrors.hospitalId && (
                <p className="text-[var(--ink)]">{formErrors.hospitalId}</p>
              )}
            </div>
          ) : (
            <p className="text-[var(--ink)]">
              No active hospitals listed yet. You can still register and request affiliation once a hospital joins.
            </p>
          )}
          <Input
            label="Department (optional)"
            placeholder="e.g. Cardiology"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            disabled={loading}
          />
        </div>
      )}

      {role === "hospital" && (
        <p className="rounded-xl border border-[#9bfeff] bg-[#ffffff] p-3 text-xs text-[var(--ink)]">
          Hospital accounts are reviewed before activation.
        </p>
      )}

      <Input
        label={role === "hospital" ? "Hospital name" : "Full name"}
        placeholder={role === "hospital" ? "City General Hospital" : "Your name"}
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        error={formErrors.fullName}
        disabled={loading}
        required
      />

      <Input
        label="Email"
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={formErrors.email}
        disabled={loading}
        required
      />

      <div className="space-y-1.5">
        <label htmlFor="reg-password" className="block text-xs font-medium text-[var(--ink)]">
          Password
        </label>
        <div className="relative">
          <input
            id="reg-password"
            type={showPassword ? "text" : "password"}
            placeholder="8+ characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            required
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 pr-10 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-secondary)] focus:outline-none focus:ring-2 focus:ring-[#9bfeff] ${
              formErrors.password ? "border-[var(--ink)]/60" : "border-[#9bfeff]"
            }`}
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
        {formErrors.password && (
          <p className="text-xs text-[var(--ink)]">{formErrors.password}</p>
        )}
      </div>

      <Input
        label="Confirm password"
        type="password"
        placeholder="Repeat password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={formErrors.confirmPassword}
        disabled={loading}
        required
      />

      <Button type="submit" variant="primary" className="w-full" isLoading={loading}>
        Create account
      </Button>

      <p className="text-center text-xs text-[var(--ink-secondary)] pt-1">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[var(--ink-secondary)] underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}
