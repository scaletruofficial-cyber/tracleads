import { Link, useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useState } from "react";

import { ErrorState } from "@/components/app/error-state";
import { NotificationRow } from "@/components/notifications/notification-row";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useMarkAllRead,
  useMarkRead,
  useRecentNotifications,
  useUnreadCount,
} from "@/hooks/use-notifications";
import { notificationTarget, type AppNotification } from "@/lib/notifications";

/** Header entry point: bell with an unread badge and the latest notifications. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const unread = useUnreadCount().data ?? 0;
  const recent = useRecentNotifications(open);
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  const openNotification = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n.id);
    setOpen(false);
    const target = notificationTarget(n);
    if (target)
      void navigate({ to: target.to, params: target.params, search: target.search } as never);
  };

  const items = recent.data?.data ?? [];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="tertiary"
          size="icon-sm"
          className="relative"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <Bell />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="text-label text-foreground">Notifications</p>
          {unread > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto p-0 text-xs"
              disabled={markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              Mark all as read
            </Button>
          ) : null}
        </div>

        {recent.isLoading ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : recent.isError ? (
          <ErrorState
            variant="bare"
            className="py-8"
            title="Couldn't load notifications"
            description="Please try again."
            onRetry={() => void recent.refetch()}
          />
        ) : items.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-label text-foreground">You're all caught up</p>
            <p className="mt-1 text-sm text-muted-foreground">
              New leads, task reminders and deal updates will appear here.
            </p>
          </div>
        ) : (
          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <NotificationRow notification={n} onOpen={openNotification} />
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-border px-4 py-2.5 text-center">
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="text-label text-primary-deep hover:underline"
          >
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
