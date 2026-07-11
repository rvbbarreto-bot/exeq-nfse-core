import type { SelectHTMLAttributes } from "react";
import { cn } from "../../../lib/cn.js";

export type SelectOption = { value: string; label: string };

export type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
};

export function SelectField({
  label,
  options,
  placeholder = "Selecione...",
  error,
  className,
  id,
  ...props
}: SelectFieldProps) {
  const selectId = id ?? props.name;
  return (
    <label className="block w-full">
      <span className="exeq-label">{label}</span>
      <select
        id={selectId}
        className={cn("exeq-input", error && "border-error-border", className)}
        {...props}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error ? (
        <p className="mt-1 text-xs text-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </label>
  );
}
