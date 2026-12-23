import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  variant?: "card" | "bare";
  className?: string;
};

/**
 * Human-readable failure state. Never surface raw API errors here.
 */
export function ErrorState({
  title = "We couldn't load this page",
  description = "Something went wrong while loading the data. Please try again in a moment.",
  onRetry,
  retryLabel = "Try again",
  variant = "card",
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        variant === "card" && "rounded-xl border border-border bg-card shadow-soft",
        className,
      )}
    >
      <span className="mb-5 flex size-12 items-center justify-center rounded-xl bg-destructive-soft text-destructive">
        <AlertTriangle className="size-6" strokeWidth={1.75} />
      </span>
      <h3 className="text-section-title text-foreground">{title}</h3>
      <p className="mt-2 max-w-sm text-body text-muted-foreground">{description}</p>
      {onRetry ? (
        <Button variant="secondary" className="mt-6" onClick={onRetry}>
          <RotateCcw />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
