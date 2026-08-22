import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type MetricCardProps = {
  label: string;
  value: string;
  /** Short supporting detail, e.g. "3 overdue" or "₦8.4M". */
  hint?: string;
  trend?: { direction: "up" | "down"; value: string };
  icon?: LucideIcon;
  className?: string;
};

export function MetricCard({ label, value, hint, trend, icon: Icon, className }: MetricCardProps) {
  const TrendIcon = trend?.direction === "down" ? ArrowDownRight : ArrowUpRight;

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-5 shadow-soft transition-shadow hover:shadow-raised",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-label text-muted-foreground">{label}</p>
        {Icon ? (
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-metric text-foreground">{value}</p>
      <div className="mt-2 flex items-center gap-2">
        {trend ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium",
              trend.direction === "up"
                ? "bg-success-soft text-foreground"
                : "bg-destructive-soft text-destructive",
            )}
          >
            <TrendIcon className="size-3.5" />
            {trend.value}
          </span>
        ) : null}
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
    </div>
  );
}
