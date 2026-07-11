import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../../lib/cn.js";

const badgeVariants = cva("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", {
  variants: {
    variant: {
      default: "bg-surface-secondary text-text-secondary",
      success: "bg-success-surface text-success-text border border-success-border",
      warning: "bg-warning-surface text-warning-text border border-warning-border",
      error: "bg-error-surface text-error-text border border-error-border",
      info: "bg-primary-light text-text-primary",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}
