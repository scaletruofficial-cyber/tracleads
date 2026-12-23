import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/app/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_workspace/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Tracleads" },
      {
        name: "description",
        content: "Manage your workspace profile, preferences and integrations in Tracleads.",
      },
      { property: "og:title", content: "Settings — Tracleads" },
      {
        property: "og:description",
        content: "Manage your workspace profile, preferences and integrations in Tracleads.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const sections = [
  { value: "workspace", label: "Workspace", copy: "Business name, industry and branding." },
  { value: "profile", label: "Profile", copy: "Your name, email and notification preferences." },
  { value: "integrations", label: "Integrations", copy: "Website forms, API keys and webhooks." },
  { value: "billing", label: "Billing", copy: "Plan, invoices and payment method." },
];

function SettingsPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Settings"
        description="Configure how Tracleads works for this workspace."
      />
      <Tabs defaultValue="workspace" className="space-y-4">
        <TabsList>
          {sections.map((section) => (
            <TabsTrigger key={section.value} value={section.value}>
              {section.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {sections.map((section) => (
          <TabsContent key={section.value} value={section.value}>
            <EmptyState
              icon={Settings}
              title={`${section.label} settings are coming soon`}
              description={section.copy}
            />
          </TabsContent>
        ))}
      </Tabs>
    </PageContainer>
  );
}
