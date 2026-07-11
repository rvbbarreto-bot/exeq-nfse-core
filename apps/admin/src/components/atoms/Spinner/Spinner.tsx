import { cn } from "../../../lib/cn.js";

export function Spinner({ size = "md", className }: { size?: "sm" | "md"; className?: string }) {
  const dim = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span
      className={cn("inline-block animate-spin rounded-full border-2 border-current border-t-transparent", dim, className)}
      role="status"
      aria-label="Carregando"
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-exeq bg-surface-secondary", className)} aria-hidden="true" />;
}
