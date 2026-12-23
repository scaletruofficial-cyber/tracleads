import { createFileRoute } from "@tanstack/react-router";
import { Download, PieChart } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/reports")({
  head: () => ({
    meta: [
      { title: "Reports — Tracleads" },
      {
        name: "description",
        content: "Understand lead sources, pipeline health and team performance over time.",
      },
      { property: "og:title", content: "Reports — Tracleads" },
      {
        property: "og:description",
        content: "Understand lead sources, pipeline health and team performance over time.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportsPage,
});

function ReportsPage() {
  return (
    <ModulePlaceholder
      title="Reports"
      description="Insight into lead sources, pipeline health and team performance."
      icon={PieChart}
      emptyTitle="No reports available yet"
      emptyDescription="Once your workspace has leads and deals, reports will be generated here."
      action={
        <Button variant="secondary">
          <Download />
          Export
        </Button>
      }
    />
  );
}
