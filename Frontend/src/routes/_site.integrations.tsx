import { createFileRoute } from "@tanstack/react-router";
import { Code2, FormInput, PlugZap, Webhook } from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { FeatureCard, Section, SectionIntro } from "@/components/site/section";
import { Badge } from "@/components/ui/badge";

const title = "Integrations — Connect Tracleads to the tools you already use";
const description =
  "Send leads into Tracleads through website forms, signed webhooks, an embeddable capture snippet and a documented REST API.";

export const Route = createFileRoute("/_site/integrations")({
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
  component: IntegrationsPage,
});

const channels = [
  {
    icon: <FormInput className="size-5" />,
    title: "Website forms",
    description:
      "Point your existing website or landing page form at Tracleads and enquiries become leads automatically.",
  },
  {
    icon: <Webhook className="size-5" />,
    title: "Signed webhooks",
    description:
      "Other systems can push lead events to Tracleads over signed webhooks, verified before anything is created.",
  },
  {
    icon: <Code2 className="size-5" />,
    title: "Embeddable capture",
    description:
      "A small JavaScript snippet you can drop into any page to capture leads without building a backend.",
  },
  {
    icon: <PlugZap className="size-5" />,
    title: "REST API",
    description:
      "A documented REST API for teams that want to create and read records from their own applications.",
  },
];

const platforms = [
  { name: "Website forms", status: "Available" },
  { name: "Webhooks", status: "Available" },
  { name: "REST API", status: "Available" },
  { name: "Embeddable snippet", status: "Available" },
  { name: "Shopify", status: "Coming soon" },
  { name: "WooCommerce", status: "Coming soon" },
];

function IntegrationsPage() {
  return (
    <>
      <Section>
        <SectionIntro
          eyebrow="Integrations"
          title="Connect the tools your business already uses"
          description="Every channel below feeds the same lead-creation logic inside Tracleads, so a lead behaves identically no matter where it came from."
        />
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {channels.map((channel) => (
            <FeatureCard key={channel.title} {...channel} />
          ))}
        </div>
      </Section>

      <Section muted>
        <SectionIntro
          eyebrow="Status"
          title="What's available today"
          description="We label integrations honestly. Anything marked coming soon is planned, not shipped."
        />
        <ul className="mx-auto mt-10 grid max-w-3xl gap-3 sm:grid-cols-2">
          {platforms.map((platform) => (
            <li
              key={platform.name}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
            >
              <span className="text-label text-foreground">{platform.name}</span>
              <Badge variant={platform.status === "Available" ? "success" : "secondary"}>
                {platform.status}
              </Badge>
            </li>
          ))}
        </ul>
      </Section>

      <CtaBand
        title="Bring your leads in from day one"
        description="Start a free month and connect your first source in minutes."
      />
    </>
  );
}
