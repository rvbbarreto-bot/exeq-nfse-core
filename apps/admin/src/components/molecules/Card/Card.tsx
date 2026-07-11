import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../../lib/cn.js";

export function Card({
  title,
  children,
  className,
  ...props
}: HTMLAttributes<HTMLElement> & {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("exeq-card space-y-4", className)} {...props}>
      {title ? <h2 className="text-lg font-semibold text-text-primary">{title}</h2> : null}
      {children}
    </section>
  );
}
