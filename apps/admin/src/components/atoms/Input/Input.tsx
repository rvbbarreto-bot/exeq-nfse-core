import type { InputHTMLAttributes } from "react";
import { cn } from "../../../lib/cn.js";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
};

export function Input({ className, label, error, id, ...props }: InputProps) {
  const inputId = id ?? props.name;
  return (
    <div className="w-full">
      {label ? (
        <label htmlFor={inputId} className="exeq-label">
          {label}
        </label>
      ) : null}
      <input id={inputId} className={cn("exeq-input", error && "border-error-border", className)} {...props} />
      {error ? (
        <p className="mt-1 text-xs text-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
