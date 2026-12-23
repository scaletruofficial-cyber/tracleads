import { AtSign, Bell, Handshake, ListChecks, Users, type LucideIcon } from "lucide-react";

import { timeAgo, type AppNotification, type NotificationCategory } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const ICONS: Record<NotificationCategory, LucideIcon> = {
  assignment: AtSign,
  task: ListChecks,
  deal: Handshake,
  team: Users,
};

/** One notification. Unread items are marked with a dot and bolder text; the whole row opens the record. */
export function NotificationRow({
  notification,
  onOpen,
  className,
}: {
  notification: AppNotification;
  onOpen: (n: AppNotification) => void;
  className?: string;
}) {
  const Icon = ICONS[notification.category] ?? Bell;
  const unread = !notification.readAt;
  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={cn(
        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none",
        unread && "bg-primary-soft/40",
        className,
      )}
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary">
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm text-foreground", unread && "font-semibold")}>
          {notification.message}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          <time dateTime={notification.createdAt}>{timeAgo(notification.createdAt)}</time>
          {unread ? <span className="sr-only"> (unread)</span> : null}
        </span>
      </span>
      {unread ? (
        <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-hidden />
      ) : null}
    </button>
  );
}
