import React from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className = "",
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#ffffff] disabled:opacity-45 disabled:cursor-not-allowed rounded-xl cursor-pointer active:scale-[0.98]";

    const variantStyles = {
      primary:
        "bg-[#9bfeff] text-[var(--ink)] border border-[#9bfeff] hover:bg-gradient-to-r hover:from-[#9bfeff] hover:to-[#ffffff] hover:border-[var(--ink)]/30 shadow-sm",
      secondary:
        "bg-[#9bfeff]/35 text-[var(--ink)] border border-[#9bfeff] hover:bg-[#9bfeff]/60",
      outline:
        "border border-[#9bfeff] bg-[#ffffff] text-[var(--ink)] hover:bg-[#9bfeff]/25",
      // Inverted duotone for destructive / critical actions
      danger:
        "bg-[var(--ink)] text-[#9bfeff] border border-[var(--ink)] hover:opacity-90 shadow-sm",
      ghost:
        "text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#9bfeff]/25 bg-transparent",
    };

    const sizeStyles = {
      sm: "text-xs px-3.5 py-2 gap-1.5 min-h-[36px]",
      md: "text-sm px-4 py-2.5 gap-2 min-h-[42px]",
      lg: "text-sm px-6 py-3 gap-2 min-h-[46px]",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
        {...props}
      >
        {isLoading && (
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-current" />
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
