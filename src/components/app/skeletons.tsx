import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Reusable loading patterns — never show an unexplained blank screen. */

export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
      <div className="flex items-center gap-4 border-b border-border px-5 py-3.5">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton key={index} className="h-3 flex-1 rounded" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-4 border-b border-border px-5 py-4 last:border-b-0">
          {Array.from({ length: columns }).map((_, colIndex) => (
            <Skeleton
              key={colIndex}
              className={cn("h-4 flex-1 rounded", colIndex === 0 && "max-w-[180px]")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3 rounded-xl border border-border bg-card p-5 shadow-soft", className)}>
      <Skeleton className="h-3 w-24 rounded" />
      <Skeleton className="h-7 w-32 rounded" />
      <Skeleton className="h-3 w-20 rounded" />
    </div>
  );
}

export function MetricGridSkeleton({ items = 4 }: { items?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: items }).map((_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-soft">
        <Skeleton className="h-6 w-48 rounded" />
        <Skeleton className="h-4 w-full rounded" />
        <Skeleton className="h-4 w-5/6 rounded" />
        <Skeleton className="h-4 w-2/3 rounded" />
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-soft">
        <Skeleton className="h-4 w-28 rounded" />
        <Skeleton className="h-4 w-full rounded" />
        <Skeleton className="h-4 w-3/4 rounded" />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <MetricGridSkeleton />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TableSkeleton rows={4} columns={4} />
        <CardSkeleton className="h-full" />
      </div>
    </div>
  );
}
