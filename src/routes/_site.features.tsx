import { createFileRoute } from "@tanstack/react-router";
import {
  BarChart3,
  Building2,
  CalendarDays,
  Handshake,
  UserPlus,
} from "lucide-react";

import { CtaBand } from "@/components/site/cta-band";
import { Section, SectionIntro } from "@/components/site/section";

const title = "Features — Tracleads CRM and sales workspace";
const description =
  "Lead management, sales pipeline, customer records, productivity tools and insights — grouped into the way sales teams actually work.";

export const Route = createFileRoute("/_site/features")({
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
  component: FeaturesPage,
});

const groups = [
  {
    icon: UserPlus,
    title: "Lead management",
    description: "Everything that happens before a lead becomes a deal.",
    items: [
      "Capture leads from websites, forms and other sources",
      "Organize leads with search and filters",
      "Track lead source and attribution",
      "Assign leads to the right owner",
      "Lead status and stage tracking",
      "Follow-up reminders so nothing goes cold",
    ],
  },
  {
    icon: Handshake,
    title: "Sales management",
    description: "A pipeline that reflects how your team really sells.",
    items: [
      "Deals with values and expected outcomes",
      "Pipeline view across stages",
      "Stage movement and history",
      "Deal assignment and ownership",
      "Sales activity on every record",
    ],
  },
  {
    icon: Building2,
    title: "Customer management",
    description: "The full relationship, not just a contact row.",
    items: [
      "Contacts and companies",
      "Complete customer history",
      "Notes and interaction logs",
      "Activity timeline per record",
    ],
  },
  {
    icon: CalendarDays,
    title: "Productivity",
    description: "Keep the day-to-day work moving.",
    items: [
      "Tasks tied to leads, deals and customers",
      "Calendar of upcoming work",
      "Notifications for what needs attention",
      "Team collaboration on shared records",
    ],
  },
  {
    icon: BarChart3,
    title: "Insights",
    description: "Understand performance without exporting anything.",
    items: [
      "Reports across leads and deals",
      "Lead source performance",
      "Sales performance over time",
      "Team activity insights",
    ],
  },
];

function FeaturesPage() {
  return (
    <>
      <Section>
        <SectionIntro
          eyebrow="Features"
          title="Built around the work, not around a feature list"
          description="Tracleads groups its capabilities the way a sales and customer team actually operates — from first enquiry to ongoing support."
        />
        <div className="mt-12 space-y-6">
          {groups.map((group) => (
            <article
              key={group.title}
              className="grid gap-6 rounded-xl border border-border bg-card p-6 shadow-soft lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:p-8"
            >
              <div>
                <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-deep">
                  <group.icon className="size-5" />
                </span>
                <h2 className="text-section-title text-foreground">{group.title}</h2>
                <p className="mt-2 text-body text-muted-foreground">{group.description}</p>
              </div>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {group.items.map((item) => (
                  <li
                    key={item}
                    className="rounded-lg border border-border bg-background px-3 py-2.5 text-label text-foreground"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Section>

      <CtaBand
        title="See these features in your own workspace"
        description="Start a free month and set Tracleads up around your own leads and pipeline."
      />
    </>
  );
}
