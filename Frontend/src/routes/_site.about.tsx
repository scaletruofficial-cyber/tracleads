import { createFileRoute } from "@tanstack/react-router";
import { HeartHandshake, Waypoints } from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { FeatureCard, Section, SectionIntro } from "@/components/site/section";

const title = "About Tracleads — Built by Scaletru";
const description =
  "Tracleads was built by Scaletru to make it easier for growing businesses to manage leads, sales and customer relationships.";

export const Route = createFileRoute("/_site/about")({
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
  component: AboutPage,
});

function AboutPage() {
  return (
    <>
      <Section>
        <SectionIntro
          eyebrow="About Tracleads"
          title="Built from a real need to keep business relationships together"
          description="Tracleads was built by Scaletru after experiencing the everyday friction of managing customers across inboxes, spreadsheets, chats and disconnected tools."
        />
        <div className="mx-auto mt-12 grid max-w-4xl gap-5 md:grid-cols-2">
          <FeatureCard
            icon={<HeartHandshake className="size-5" />}
            title="For real business work"
            description="Tracleads is designed around the practical moments that matter: capturing an enquiry, knowing who owns it, following up and remembering the relationship afterwards."
          />
          <FeatureCard
            icon={<Waypoints className="size-5" />}
            title="One connected workflow"
            description="The product brings leads, sales and customer support into one calm workspace so growing teams can spend less time piecing together context."
          />
        </div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-body text-muted-foreground">
          Tracleads is the product brand. Scaletru is the team building and using it.
        </p>
      </Section>
      <CtaBand title="Build a calmer way to manage customers" description="Start with a free month and see how Tracleads fits your team." />
    </>
  );
}
