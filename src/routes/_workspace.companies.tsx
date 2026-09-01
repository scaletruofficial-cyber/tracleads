import { createFileRoute } from "@tanstack/react-router";
import { Building2, Plus } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/companies")({
  head: () => ({
    meta: [
      { title: "Companies — Tracleads" },
      {
        name: "description",
        content: "Group contacts and deals under the organisations you sell to.",
      },
      { property: "og:title", content: "Companies — Tracleads" },
      {
        property: "og:description",
        content: "Group contacts and deals under the organisations you sell to.",
      },
    ],
  }),
  component: CompaniesPage,
});

function CompaniesPage() {
  return (
    <ModulePlaceholder
      title="Companies"
      description="Organisations your contacts and deals belong to."
      icon={Building2}
      emptyTitle="No companies yet"
      emptyDescription="Add a company to group its contacts, deals and activity together."
      action={
        <Button>
          <Plus />
          Add company
        </Button>
      }
    />
  );
}
