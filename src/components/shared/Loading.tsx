import React from "react";
import { Loader2 } from "lucide-react";

interface LoadingProps {
  message?: string;
  size?: "sm" | "md" | "lg";
  fullScreen?: boolean;
}

export function Loading({
  message = "Loading...",
  size = "md",
  fullScreen = false,
}: LoadingProps) {
  const sizeClasses = { sm: "w-5 h-5", md: "w-8 h-8", lg: "w-10 h-10" };
  const content = (
    <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
      <Loader2
        className={`${sizeClasses[size]} animate-spin text-[var(--ink-secondary)]`}
        aria-hidden="true"
      />
      {message && <p className="text-sm font-medium text-[var(--ink-secondary)]">{message}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm">
        {content}
      </div>
    );
  }
  return content;
}

export default Loading;
