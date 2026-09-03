import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";

export function CtaBand({
  title = "Ready to bring your leads into one place?",
  description = "Start your free month of Tracleads. No credit card needed to explore the workspace.",
  secondaryLabel = "Book a demo",
  secondaryTo = "/contact",
}: {
  title?: string;
  description?: string;
  secondaryLabel?: string;
  secondaryTo?: string;
}) {
  return (
    <section className="bg-primary-soft">
      <div className="mx-auto w-full max-w-[1200px] px-4 py-16 text-center lg:px-8 lg:py-20">
        <h2 className="mx-auto max-w-2xl text-page-title text-foreground lg:text-[2rem]">{title}</h2>
        <p className="mx-auto mt-3 max-w-xl text-body text-muted-foreground">{description}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link to="/auth/signup">Start Free Trial</Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link to={secondaryTo}>{secondaryLabel}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
