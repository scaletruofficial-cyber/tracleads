import { createFileRoute } from "@tanstack/react-router";
import { Briefcase, Building2, Megaphone, ShoppingBag, Users } from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { FeatureCard, Section, SectionIntro } from "@/components/site/section";

const title = "Solutions — Tracleads for service, real estate and growing teams";
const description =
  "How service businesses, real estate teams, agencies, e-commerce brands and growing teams use Tracleads to manage leads, sales and customers.";

export const Route = createFileRoute("/_site/solutions")({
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
  component: SolutionsPage,
});

const solutions = [
  {
    icon: <Briefcase className="size-5" />,
    title: "Service businesses",
    description:
      "Capture enquiries as they arrive, assign them to the right person, follow up on time and keep the customer record afterwards.",
  },
  {
    icon: <Building2 className="size-5" />,
    title: "Real estate",
    description:
      "Manage property enquiries and prospects, keep agents aligned on who owns what, and track deals through to close.",
  },
  {
    icon: <Megaphone className="size-5" />,
    title: "Agencies",
    description:
      "Keep leads, clients, proposals and ongoing relationships in one place instead of across inboxes and documents.",
  },
  {
    icon: <ShoppingBag className="size-5" />,
    title: "E-commerce",
    description:
      "Bring customer and order information into a single relationship view so support and sales work from the same record.",
  },
  {
    icon: <Users className="size-5" />,
    title: "Growing teams",
    description:
      "Give a growing team a shared system for leads, sales and customer management as headcount and volume increase.",
  },
];

function SolutionsPage() {
  return (
    <>
      <Section>
        <SectionIntro
          eyebrow="Solutions"
          title="Examples of how teams put Tracleads to work"
          description="These are common ways businesses use Tracleads. Every workspace is set up around your own leads, stages and team."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {solutions.map((solution) => (
            <FeatureCard key={solution.title} {...solution} />
          ))}
        </div>
      </Section>

      <CtaBand
        title="Not sure how it fits your business?"
        description="Tell us how your team works today and we'll walk you through the setup."
        secondaryLabel="Explore Features"
        secondaryTo="/features"
      />
    </>
  );
}
