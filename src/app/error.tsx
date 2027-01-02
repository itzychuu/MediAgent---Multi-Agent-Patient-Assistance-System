"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertCircle, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("MediAgent runtime error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 bg-gradient-to-br from-white via-[#ffffff] to-[#9bfeff]/45">
      <div className="w-full max-w-sm rounded-3xl border border-[#9bfeff] bg-white/95 p-8 shadow-sm text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9bfeff]/25 text-[var(--ink)]">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-[var(--ink)]">Something went wrong</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Please try again or return to the home page.
        </p>
        <div className="flex flex-col gap-2 pt-2">
          <Button variant="primary" onClick={() => reset()} className="w-full">
            <RotateCcw className="h-4 w-4" />
            <span>Try again</span>
          </Button>
          <Link href="/">
            <Button variant="outline" className="w-full">
              <Home className="h-4 w-4" />
              <span>Home</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
