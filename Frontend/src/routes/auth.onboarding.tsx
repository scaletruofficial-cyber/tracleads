import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, CircleUserRound, Sparkles, UsersRound } from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth/onboarding")({
  head: () => ({
    meta: [
      { title: "Set up Tracleads — Onboarding" },
      {
        name: "description",
        content: "Choose a starting point for your new Tracleads workspace.",
      },
      { property: "og:title", content: "Set up Tracleads — Onboarding" },
      {
        property: "og:description",
        content: "Choose a starting point for your new Tracleads workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OnboardingPage,
});

const setupOptions = [
  {
    icon: CircleUserRound,
    title: "Start with my leads",
    description: "Bring your current lead process into one organized workspace.",
  },
  {
    icon: UsersRound,
    title: "Invite my team",
    description: "Set up a shared place for ownership, follow-up and customer context.",
  },
  {
    icon: Sparkles,
    title: "Explore first",
    description: "Take a look around and decide how you want to configure Tracleads.",
  },
];

function OnboardingPage() {
  return (
    <div>
      <p className="text-eyebrow text-primary">Step 3 of 3</p>
      <h1 className="mt-3 text-page-title text-foreground">Make Tracleads yours</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Choose a starting point. This is a preview of the setup journey — your choices will connect to your workspace in the next sprint.
      </p>

      <div className="mt-8 space-y-3">
        {setupOptions.map((option) => (
          <div key={option.title} className="flex gap-3 rounded-xl border border-border bg-card p-4 shadow-soft">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-deep">
              <option.icon className="size-4" />
            </span>
            <div>
              <h2 className="text-label text-foreground">{option.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{option.description}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-success/30 bg-success-soft p-4">
        <div className="flex gap-3">
          <Check className="mt-0.5 size-4 shrink-0 text-foreground" />
          <p className="text-sm text-foreground">Your first month is free. No credit card is needed to get started.</p>
        </div>
      </div>

      <Button asChild className="mt-8 w-full" size="lg">
        <Link to="/dashboard">Open my workspace</Link>
      </Button>
    </div>
  );
}