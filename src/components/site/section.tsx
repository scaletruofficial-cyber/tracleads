import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Section({
  children,
  className,
  muted = false,
  id,
}: {
  children: ReactNode;
  className?: string;
  muted?: boolean;
  id?: string;
}) {
  return (
    <section id={id} className={cn(muted ? "bg-card" : "bg-background", "border-b border-border")}>
      <div className={cn("mx-auto w-full max-w-[1200px] px-4 py-16 lg:px-8 lg:py-24", className)}>
        {children}
      </div>
    </section>
  );
}

export function SectionIntro({
  eyebrow,
  title,
  description,
  align = "center",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={cn("max-w-2xl space-y-3", align === "center" && "mx-auto text-center")}>
      {eyebrow ? <p className="text-eyebrow text-primary">{eyebrow}</p> : null}
      <h2 className="text-page-title text-foreground lg:text-[2rem]">{title}</h2>
      {description ? <p className="text-body text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function FeatureCard({
  icon,
  title,
  description,
  children,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-soft">
      {icon ? (
        <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-deep">
          {icon}
        </span>
      ) : null}
      <h3 className="text-section-title text-foreground">{title}</h3>
      {description ? <p className="mt-2 text-body text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}
