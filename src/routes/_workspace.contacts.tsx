import { createFileRoute } from "@tanstack/react-router";
import { Contact, Plus } from "lucide-react";

import { ModulePlaceholder } from "@/components/app/module-placeholder";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_workspace/contacts")({
  head: () => ({
    meta: [
      { title: "Contacts — Tracleads" },
      {
        name: "description",
        content: "Keep every customer and prospect contact organised alongside their activity.",
      },
      { property: "og:title", content: "Contacts — Tracleads" },
      {
        property: "og:description",
        content: "Keep every customer and prospect contact organised alongside their activity.",
      },
    ],
  }),
  component: ContactsPage,
});

function ContactsPage() {
  return (
    <ModulePlaceholder
      title="Contacts"
      description="People you work with, connected to their companies, deals and history."
      icon={Contact}
      emptyTitle="No contacts yet"
      emptyDescription="Contacts appear here as leads convert, or you can add someone manually."
      action={
        <Button>
          <Plus />
          Add contact
        </Button>
      }
    />
  );
}
