import { Link, createFileRoute } from "@tanstack/react-router";
import { Check } from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { Section, SectionIntro } from "@/components/site/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const title = "Pricing — Tracleads CRM plans";
const description =
  "Explore the Tracleads subscription model: your first month is free, followed by a clear recurring monthly plan.";

export const Route = createFileRoute("/_site/pricing")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PricingPage,
});

const included = [
  "Lead, sales and customer management",
  "Tasks, calendar and team activity",
  "Reports and performance insights",
  "Website forms, webhooks and API access",
];

function PricingPage() {
  return (
    <>
      <Section>
        <SectionIntro
          eyebrow="Pricing"
          title="One clear plan to get your team moving"
          description="Tracleads starts with a free first month, then continues as a recurring monthly subscription. Final plan figures will be configurable as billing is introduced."
        />
        <div className="mx-auto mt-12 max-w-xl rounded-2xl border border-primary/30 bg-card p-7 shadow-raised sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-eyebrow text-primary">Tracleads workspace</p>
              <h2 className="mt-2 text-page-title text-foreground">Business plan</h2>
            </div>
            <Badge variant="success">First month free</Badge>
          </div>
          <div className="mt-8 border-y border-border py-6">
            <p className="text-sm text-muted-foreground">Monthly subscription</p>
            <p className="mt-1 text-3xl font-semibold text-foreground">Pricing to be announced</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Configurable pricing, user limits and integration limits will be shown here before billing launches.
            </p>
          </div>
          <ul className="space-y-3 py-6">
            {included.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-body text-foreground">
                <Check className="mt-1 size-4 shrink-0 text-success" />
                {item}
              </li>
            ))}
          </ul>
          <Button asChild className="w-full" size="lg">
            <Link to="/auth/signup">Start Free Trial</Link>
          </Button>
        </div>
      </Section>
      <CtaBand
        title="Want to talk through the right setup?"
        description="Book a conversation with the team while pricing and billing are being finalized."
        secondaryLabel="Book a demo"
      />
    </>
  );
}
