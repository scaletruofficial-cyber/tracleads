import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Lightbulb, NotebookTabs } from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { FeatureCard, Section, SectionIntro } from "@/components/site/section";
import { Button } from "@/components/ui/button";

const title = "Resources — CRM education and sales tips | Tracleads";
const description =
  "Practical guides, CRM education, sales tips and customer-management resources from the Tracleads team.";

export const Route = createFileRoute("/_site/resources")({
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
  component: ResourcesPage,
});

const resources = [
  {
    icon: <BookOpen className="size-5" />,
    title: "Guides",
    description: "Straightforward guidance for building a lead and customer workflow that your team can actually keep up with.",
  },
  {
    icon: <NotebookTabs className="size-5" />,
    title: "CRM education",
    description: "Learn the foundations: lead stages, ownership, customer history and the habits that keep records useful.",
  },
  {
    icon: <Lightbulb className="size-5" />,
    title: "Sales tips",
    description: "Practical ideas for better follow-up, clearer pipeline conversations and more consistent team activity.",
  },
];

function ResourcesPage() {
  return (
    <>
      <Section>
        <SectionIntro
          eyebrow="Resources"
          title="Useful ideas for the work between enquiry and customer"
          description="A lightweight library of guides, articles and practical advice. More resources are coming as Tracleads grows."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {resources.map((resource) => (
            <FeatureCard key={resource.title} {...resource}>
              <Button asChild variant="tertiary" className="mt-5 px-0">
                <Link to="/contact">
                  Talk to the team <ArrowRight />
                </Link>
              </Button>
            </FeatureCard>
          ))}
        </div>
      </Section>
      <CtaBand
        title="Prefer a conversation over a guide?"
        description="We'll help you think through how Tracleads could fit the way your business works."
        secondaryLabel="Contact us"
      />
    </>
  );
}
