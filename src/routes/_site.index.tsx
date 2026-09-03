import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  Headphones,
  Inbox,
  LineChart,
  Target,
} from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { ProductPreview } from "@/components/site/product-preview";
import { FeatureCard, Section, SectionIntro } from "@/components/site/section";
import { Button } from "@/components/ui/button";

const title = "Tracleads — Track leads. Automate sales. Manage customers.";
const description =
  "Tracleads helps businesses capture leads, streamline sales and manage customer relationships in one place.";

export const Route = createFileRoute("/_site/")({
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
  component: HomePage,
});

const pillars = [
  {
    icon: <Target className="size-5" />,
    title: "Track",
    description:
      "Capture, organize and manage leads coming from your website, landing pages, bookings and other sources.",
  },
  {
    icon: <Bot className="size-5" />,
    title: "Automate",
    description:
      "Make repetitive sales work easier with follow-ups, tasks, assignments and simple workflows.",
  },
  {
    icon: <Headphones className="size-5" />,
    title: "Support",
    description:
      "Keep customer information, interactions and support activity organized in one shared place.",
  },
];

const steps = [
  {
    number: "01",
    title: "Capture",
    description: "A lead arrives from your website, a form, a booking or another source.",
  },
  {
    number: "02",
    title: "Organize",
    description: "Tracleads records the lead with its source, owner and status — nothing gets lost.",
  },
  {
    number: "03",
    title: "Follow up",
    description: "Tasks, reminders and assignments keep the conversation moving forward.",
  },
  {
    number: "04",
    title: "Grow the relationship",
    description: "Won deals become customers with their full history and support activity intact.",
  },
];

const flow = ["Website & other sources", "Tracleads", "Leads", "Sales", "Customers", "Support"];

function FlowStrip() {
  return (
    <ol className="flex flex-wrap items-center justify-center gap-2">
      {flow.map((node, index) => (
        <li key={node} className="flex items-center gap-2">
          <span className="rounded-lg border border-border bg-card px-3 py-2 text-label text-foreground shadow-soft">
            {node}
          </span>
          {index < flow.length - 1 ? (
            <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function HomePage() {
  return (
    <>
      <section className="border-b border-border">
        <div className="mx-auto grid w-full max-w-[1200px] items-center gap-12 px-4 py-16 lg:grid-cols-[1fr_1.05fr] lg:px-8 lg:py-24">
          <div>
            <p className="text-eyebrow text-primary">CRM &amp; sales platform</p>
            <h1 className="mt-4 text-page-title text-foreground sm:text-[2.5rem] sm:leading-[1.1] lg:text-display">
              Track leads.
              <br />
              Automate sales.
              <br />
              Manage customers.
            </h1>
            <p className="mt-5 max-w-lg text-body text-muted-foreground">
              Tracleads helps businesses capture leads, streamline sales and manage customer
              relationships in one place — without spreadsheets, scattered chats and forgotten
              follow-ups.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/auth/signup">Start Free Trial</Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link to="/_site/#how-it-works" hash="how-it-works">
                  See How It Works
                </Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              First month free. Built and used by Scaletru.
            </p>
          </div>

          <ProductPreview />
        </div>
      </section>

      <Section muted>
        <SectionIntro
          eyebrow="The problem"
          title="Customer information shouldn't live in five different places"
          description="Enquiries in the inbox, follow-ups in a spreadsheet, notes in a chat thread, and deals in someone's head. Tracleads brings the whole workflow together."
        />
        <div className="mt-10">
          <FlowStrip />
        </div>
      </Section>

      <Section>
        <SectionIntro
          eyebrow="Three core pillars"
          title="One workspace from first enquiry to long-term customer"
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {pillars.map((pillar) => (
            <FeatureCard key={pillar.title} {...pillar} />
          ))}
        </div>
      </Section>

      <Section muted id="how-it-works">
        <SectionIntro eyebrow="How Tracleads works" title="A simple, repeatable four-step story" />
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((step) => (
            <div
              key={step.number}
              className="rounded-xl border border-border bg-card p-6 shadow-soft"
            >
              <p className="text-eyebrow text-primary">{step.number}</p>
              <h3 className="mt-3 text-section-title text-foreground">{step.title}</h3>
              <p className="mt-2 text-body text-muted-foreground">{step.description}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <SectionIntro
              align="left"
              eyebrow="Insights"
              title="See where your leads come from and what actually closes"
              description="Reports on lead sources, sales performance and team activity, built on the same records your team works in every day."
            />
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="secondary">
                <Link to="/features">Explore Features</Link>
              </Button>
              <Button asChild variant="tertiary">
                <Link to="/pricing">View Pricing</Link>
              </Button>
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <FeatureCard
              icon={<Inbox className="size-5" />}
              title="Every lead accounted for"
              description="Source, owner, status and next action on a single record."
            />
            <FeatureCard
              icon={<LineChart className="size-5" />}
              title="Performance you can act on"
              description="Understand which channels and which stages need attention."
            />
          </div>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
