import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type TimelineItemProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  timestamp: string;
  /** Hides the connector line on the final item. */
  last?: boolean;
  children?: ReactNode;
  className?: string;
};

export function TimelineItem({
  icon: Icon,
  title,
  description,
  timestamp,
  last = false,
  children,
  className,
}: TimelineItemProps) {
  return (
    <li className={cn("relative flex gap-3 pb-6 last:pb-0", className)}>
      {!last ? (
        <span className="absolute left-4 top-9 bottom-1 w-px bg-border" aria-hidden />
      ) : null}
      <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary">
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-label text-foreground">{title}</p>
          <time className="text-xs text-muted-foreground">{timestamp}</time>
        </div>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
        {children}
      </div>
    </li>
  );
}

export function Timeline({ children, className }: { children: ReactNode; className?: string }) {
  return <ol className={cn("relative", className)}>{children}</ol>;
}
