import { createFileRoute } from "@tanstack/react-router";
import { Plus, UserPlus } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/leads")({
  head: () => ({
    meta: [
      { title: "Leads — Tracleads" },
      {
        name: "description",
        content: "Capture, qualify and follow up on every lead your business receives.",
      },
      { property: "og:title", content: "Leads — Tracleads" },
      {
        property: "og:description",
        content: "Capture, qualify and follow up on every lead your business receives.",
      },
    ],
  }),
  component: LeadsPage,
});

function LeadsPage() {
  return (
    <ModulePlaceholder
      title="Leads"
      description="Everyone who has shown interest in your business, in one place."
      icon={UserPlus}
      emptyTitle="No leads yet"
      emptyDescription="Connect your website or add your first lead manually to get started."
      action={
        <Button>
          <Plus />
          Add lead
        </Button>
      }
    />
  );
}
