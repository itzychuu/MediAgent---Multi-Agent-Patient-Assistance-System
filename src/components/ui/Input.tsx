import React from "react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", label, error, hint, id, ...props }, ref) => {
    const inputId =
      id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-[var(--ink-secondary)]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`w-full rounded-xl border bg-[#ffffff] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors focus:outline-none focus:ring-2 focus:ring-[#9bfeff] ${
            error
              ? "border-2 border-[var(--ink)]"
              : "border-[#9bfeff]/80 hover:border-[#9bfeff] focus:border-[var(--ink)]"
          } ${className}`}
          {...props}
        />
        {hint && !error && (
          <p className="text-xs text-[var(--ink-muted)]">{hint}</p>
        )}
        {error && (
          <p className="text-xs font-semibold text-[var(--ink)]" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
