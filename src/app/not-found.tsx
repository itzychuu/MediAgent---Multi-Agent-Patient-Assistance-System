import React from "react";
import Link from "next/link";
import { Activity, Home } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 bg-gradient-to-br from-white via-[#ffffff] to-[#9bfeff]/45">
      <div className="w-full max-w-sm rounded-3xl border border-[#9bfeff] bg-white/95 p-8 shadow-sm text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9bfeff] to-[#9bfeff]/25 text-[var(--ink)]">
          <Activity className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-semibold text-[var(--ink)]">Page not found</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          This page does not exist or may have moved.
        </p>
        <Link href="/" className="block pt-2">
          <Button variant="primary" className="w-full">
            <Home className="h-4 w-4" />
            <span>Back to home</span>
          </Button>
        </Link>
      </div>
    </div>
  );
}
