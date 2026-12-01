import { createFileRoute } from "@tanstack/react-router";
import { ListChecks, Plus } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks — Tracleads" },
      {
        name: "description",
        content: "Follow-ups, reminders and to-dos for your sales and support team.",
      },
      { property: "og:title", content: "Tasks — Tracleads" },
      {
        property: "og:description",
        content: "Follow-ups, reminders and to-dos for your sales and support team.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TasksPage,
});

function TasksPage() {
  return (
    <ModulePlaceholder
      title="Tasks"
      description="Follow-ups and to-dos assigned across your team."
      icon={ListChecks}
      emptyTitle="Nothing to do yet"
      emptyDescription="Create a task to schedule a follow-up or remind a teammate."
      action={
        <Button>
          <Plus />
          Add task
        </Button>
      }
    />
  );
}
