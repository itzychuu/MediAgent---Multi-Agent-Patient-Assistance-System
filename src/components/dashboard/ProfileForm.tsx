"use client";

import React, { useState, useTransition } from "react";
import { UserProfile } from "@/types";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { RoleBadge, StatusBadge } from "@/components/ui/Badge";
import { updateOwnProfile } from "@/lib/auth/profile-actions";
import { CheckCircle2, AlertCircle, Save, Lock } from "lucide-react";

interface ProfileFormProps {
  profile: UserProfile;
}

export function ProfileForm({ profile }: ProfileFormProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url || "");
  const [isPending, startTransition] = useTransition();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      try {
        await updateOwnProfile({
          full_name: fullName,
          avatar_url: avatarUrl,
        });
        setSuccessMessage("Your profile has been successfully updated.");
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while updating profile."
        );
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {successMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#9bfeff] bg-[#9bfeff]/25 p-4 text-xs text-[var(--ink-secondary)]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--ink)]/60 bg-[#9bfeff]/25 p-4 text-xs text-[var(--ink)]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ink)]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Editable Fields */}
      <div className="space-y-4">
        <div>
          <Input
            label="Full Name or Facility Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={isPending}
            required
          />
        </div>

        <div>
          <Input
            label="Avatar Image URL (Optional)"
            placeholder="https://images.example.com/avatar.jpg"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            disabled={isPending}
            hint="URL pointing to a public profile photo or institution logo"
          />
        </div>
      </div>

      <div className="pt-2">
        <Button
          type="submit"
          variant="primary"
          isLoading={isPending}
          className="w-full sm:w-auto"
        >
          <Save className="h-4 w-4 mr-2" />
          Save Changes
        </Button>
      </div>

      {/* Read-Only Protected Fields */}
      <div className="rounded-xl border border-[#9bfeff] bg-white/90 p-5 space-y-4 mt-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
          <Lock className="h-4 w-4 text-[var(--ink-secondary)]" />
          <span>Protected Security Properties</span>
        </div>

        <p className="text-xs text-[var(--ink-secondary)]">
          The following properties are governed by server-side authorization policies and cannot be modified by the client.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="rounded-lg border border-[#9bfeff] bg-[#ffffff] p-3">
            <span className="text-[11px] text-[var(--ink-secondary)] block">Registered Email</span>
            <span className="text-xs font-medium text-[var(--ink)]">{profile.email}</span>
          </div>

          <div className="rounded-lg border border-[#9bfeff] bg-[#ffffff] p-3">
            <span className="text-[11px] text-[var(--ink-secondary)] block">Assigned Role</span>
            <div className="mt-1">
              <RoleBadge role={profile.role} />
            </div>
          </div>

          <div className="rounded-lg border border-[#9bfeff] bg-[#ffffff] p-3">
            <span className="text-[11px] text-[var(--ink-secondary)] block">Account Status</span>
            <div className="mt-1">
              <StatusBadge status={profile.account_status} />
            </div>
          </div>

          <div className="rounded-lg border border-[#9bfeff] bg-[#ffffff] p-3">
            <span className="text-[11px] text-[var(--ink-secondary)] block">Member Since</span>
            <span className="text-xs font-medium text-[var(--ink)]">
              {new Date(profile.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}
            </span>
          </div>
        </div>

        <div className="text-[11px] text-[var(--ink-secondary)] font-mono pt-2 border-t border-[#9bfeff]">
          Unique UUID: {profile.id}
        </div>
      </div>
    </form>
  );
}

export default ProfileForm;
