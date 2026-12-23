import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  /** `card` sits inside a bordered surface, `bare` sits inside an existing card. */
  variant?: "card" | "bare";
  className?: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  variant = "card",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        variant === "card" && "rounded-xl border border-border bg-card shadow-soft",
        className,
      )}
    >
      <span className="mb-5 flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <Icon className="size-6" strokeWidth={1.75} />
      </span>
      <h3 className="text-section-title text-foreground">{title}</h3>
      <p className="mt-2 max-w-sm text-body text-muted-foreground">{description}</p>
      {action || secondaryAction ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {secondaryAction}
          {action}
        </div>
      ) : null}
    </div>
  );
}
