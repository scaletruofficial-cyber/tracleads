import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PageContainer } from "@/components/layout/page-container";

/**
 * Standard page layout used by every workspace module until its sprint lands.
 * Later sprints replace the `EmptyState` body with real content while keeping
 * the same header, container and toolbar structure.
 */
export function ModulePlaceholder({
  title,
  description,
  icon,
  emptyTitle,
  emptyDescription,
  action,
  toolbar,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  action?: ReactNode;
  toolbar?: ReactNode;
}) {
  return (
    <PageContainer>
      <PageHeader title={title} description={description} actions={action} />
      {toolbar}
      <EmptyState
        icon={icon}
        title={emptyTitle}
        description={emptyDescription}
        action={action}
      />
    </PageContainer>
  );
}
