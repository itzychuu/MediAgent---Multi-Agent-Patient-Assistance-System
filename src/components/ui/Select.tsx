import React from "react";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className = "", label, error, hint, options, id, ...props }, ref) => {
    const selectId =
      id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-medium text-[var(--ink-secondary)]"
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={`w-full rounded-xl border bg-[#ffffff] px-3.5 py-2.5 text-sm text-[var(--ink)] transition-colors focus:outline-none focus:ring-2 focus:ring-[#9bfeff] ${
            error
              ? "border-2 border-[var(--ink)]"
              : "border-[#9bfeff]/80 hover:border-[#9bfeff] focus:border-[var(--ink)]"
          } ${className}`}
          {...props}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              className="bg-[#ffffff] text-[var(--ink)]"
            >
              {option.label}
            </option>
          ))}
        </select>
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

Select.displayName = "Select";
