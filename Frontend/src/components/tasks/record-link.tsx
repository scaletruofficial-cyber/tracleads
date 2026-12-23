import { Link } from "@tanstack/react-router";
import { Building2, Contact, Handshake, UserPlus, type LucideIcon } from "lucide-react";

import { RELATED_KIND_LABELS, type RelatedRef } from "@/lib/tasks";

const ICONS: Record<RelatedRef["kind"], LucideIcon> = {
  lead: UserPlus,
  contact: Contact,
  company: Building2,
  deal: Handshake,
};

/** A small link to the lead, contact, company or deal a task or activity belongs to. */
export function RecordLink({ relation, className }: { relation: RelatedRef; className?: string }) {
  const Icon = ICONS[relation.kind];
  const content = (
    <>
      <Icon className="size-3.5" />
      {RELATED_KIND_LABELS[relation.kind]}
    </>
  );
  const cls = `inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground ${className ?? ""}`;
  switch (relation.kind) {
    case "lead":
      return (
        <Link to="/leads/$leadId" params={{ leadId: relation.id }} className={cls}>
          {content}
        </Link>
      );
    case "contact":
      return (
        <Link to="/contacts/$contactId" params={{ contactId: relation.id }} className={cls}>
          {content}
        </Link>
      );
    case "company":
      return (
        <Link to="/companies/$companyId" params={{ companyId: relation.id }} className={cls}>
          {content}
        </Link>
      );
    case "deal":
      return (
        <Link to="/deals/$dealId" params={{ dealId: relation.id }} className={cls}>
          {content}
        </Link>
      );
  }
}
