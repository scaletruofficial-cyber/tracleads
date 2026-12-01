import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Plus } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar — Tracleads" },
      {
        name: "description",
        content: "See meetings, follow-ups and scheduled work across your workspace.",
      },
      { property: "og:title", content: "Calendar — Tracleads" },
      {
        property: "og:description",
        content: "See meetings, follow-ups and scheduled work across your workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CalendarPage,
});

function CalendarPage() {
  return (
    <ModulePlaceholder
      title="Calendar"
      description="Meetings, follow-ups and scheduled work in one view."
      icon={CalendarDays}
      emptyTitle="Nothing scheduled"
      emptyDescription="Meetings and follow-ups you schedule will show up on this calendar."
      action={
        <Button>
          <Plus />
          Schedule
        </Button>
      }
    />
  );
}
