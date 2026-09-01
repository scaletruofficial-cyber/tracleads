import { createFileRoute } from "@tanstack/react-router";
import { UserPlus, Users } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/team")({
  head: () => ({
    meta: [
      { title: "Team — Tracleads" },
      {
        name: "description",
        content: "Invite teammates and manage their roles inside your Tracleads workspace.",
      },
      { property: "og:title", content: "Team — Tracleads" },
      {
        property: "og:description",
        content: "Invite teammates and manage their roles inside your Tracleads workspace.",
      },
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  return (
    <ModulePlaceholder
      title="Team"
      description="The people in this workspace and what they can access."
      icon={Users}
      emptyTitle="Your team is just you for now"
      emptyDescription="Invite a teammate to share leads, deals and follow-ups with them."
      action={
        <Button>
          <UserPlus />
          Invite teammate
        </Button>
      }
    />
  );
}
