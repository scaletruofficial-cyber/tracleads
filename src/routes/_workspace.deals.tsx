import { createFileRoute } from "@tanstack/react-router";
import { Handshake, Plus } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/deals")({
  head: () => ({
    meta: [
      { title: "Deals — Tracleads" },
      {
        name: "description",
        content: "Track every opportunity through your sales pipeline from new to won.",
      },
      { property: "og:title", content: "Deals — Tracleads" },
      {
        property: "og:description",
        content: "Track every opportunity through your sales pipeline from new to won.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DealsPage,
});

function DealsPage() {
  return (
    <ModulePlaceholder
      title="Deals"
      description="Your sales pipeline, from first conversation to closed business."
      icon={Handshake}
      emptyTitle="No deals yet"
      emptyDescription="Create a deal from a lead or contact to start tracking your pipeline."
      action={
        <Button>
          <Plus />
          Add deal
        </Button>
      }
    />
  );
}
