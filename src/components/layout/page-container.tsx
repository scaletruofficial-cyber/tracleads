import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Standard content width + rhythm for every workspace page. */
export function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-[1400px] space-y-6 p-4 lg:p-8", className)}>
      {children}
    </div>
  );
}

/** Filter / control strip that sits above table or list content. */
export function PageToolbar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-soft sm:flex-row sm:items-center",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Two-column detail layout: main content + secondary information. */
export function DetailLayout({
  main,
  aside,
  className,
}: {
  main: ReactNode;
  aside: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]", className)}>
      <div className="space-y-6">{main}</div>
      <aside className="space-y-6">{aside}</aside>
    </div>
  );
}
