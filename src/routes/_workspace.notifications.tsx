import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BellOff, CheckCheck } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader, SectionHeader } from "@/components/app/page-header";
import { PageContainer } from "@/components/layout/page-container";
import { NotificationRow } from "@/components/notifications/notification-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationFeed,
  useNotificationPrefs,
  useUnreadCount,
  useUpdatePrefs,
} from "@/hooks/use-notifications";
import { errorMessage } from "@/lib/api";
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_INFO,
  notificationsSearchSchema,
  notificationTarget,
  type AppNotification,
} from "@/lib/notifications";
import { toast } from "sonner";

export const Route = createFileRoute("/_workspace/notifications")({
  validateSearch: notificationsSearchSchema,
  head: () => ({
    meta: [
      { title: "Notifications — Tracleads" },
      {
        name: "description",
        content: "Assignments, task reminders and deal updates for you in Tracleads.",
      },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const unreadOnly = search.filter === "unread";
  const feed = useNotificationFeed(unreadOnly);
  const unread = useUnreadCount().data ?? 0;
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const prefs = useNotificationPrefs();
  const updatePrefs = useUpdatePrefs();

  const items = feed.data?.pages.flatMap((p) => p.data) ?? [];
  const setFilter = (filter: "all" | "unread") =>
    void navigate({
      to: "/notifications",
      search: { filter: filter === "all" ? undefined : filter },
      replace: true,
    });

  const open = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n.id);
    const target = notificationTarget(n);
    if (target)
      void navigate({ to: target.to, params: target.params, search: target.search } as never);
  };

  return (
    <PageContainer>
      <PageHeader
        title="Notifications"
        description="Assignments, reminders and updates that need your attention."
        actions={
          <Button
            variant="secondary"
            disabled={unread === 0 || markAll.isPending}
            onClick={() =>
              markAll.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })
            }
          >
            <CheckCheck />
            Mark all as read
          </Button>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Notification list" className="space-y-4">
          <div className="flex gap-2" role="group" aria-label="Filter notifications">
            <Button
              size="sm"
              variant={unreadOnly ? "secondary" : "default"}
              aria-pressed={!unreadOnly}
              onClick={() => setFilter("all")}
            >
              All
            </Button>
            <Button
              size="sm"
              variant={unreadOnly ? "default" : "secondary"}
              aria-pressed={unreadOnly}
              onClick={() => setFilter("unread")}
            >
              Unread{unread ? ` (${unread})` : ""}
            </Button>
          </div>

          {feed.isLoading ? (
            <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-soft">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded" />
              ))}
            </div>
          ) : feed.isError ? (
            <ErrorState
              title="We couldn't load your notifications"
              description={errorMessage(feed.error)}
              onRetry={() => void feed.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={BellOff}
              title={unreadOnly ? "Nothing unread" : "No notifications yet"}
              description={
                unreadOnly
                  ? "You've read everything. New activity will show up here."
                  : "When something is assigned to you or a task is due, it will appear here."
              }
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
              <ul className="divide-y divide-border">
                {items.map((n) => (
                  <li key={n.id}>
                    <NotificationRow notification={n} onOpen={open} />
                  </li>
                ))}
              </ul>
              {feed.hasNextPage ? (
                <div className="border-t border-border p-3 text-center">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={feed.isFetchingNextPage}
                    onClick={() => void feed.fetchNextPage()}
                  >
                    {feed.isFetchingNextPage ? "Loading…" : "Load older notifications"}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <aside className="space-y-4 lg:border-l lg:border-border lg:pl-6">
          <SectionHeader
            title="What you're notified about"
            description="Applies to your account only. In-app notifications only."
          />
          {prefs.isError ? (
            <p className="text-sm text-muted-foreground">
              Preferences couldn't load.{" "}
              <button className="text-primary-deep underline" onClick={() => void prefs.refetch()}>
                Try again
              </button>
            </p>
          ) : (
            <ul className="space-y-4">
              {NOTIFICATION_CATEGORIES.map((category) => {
                const info = NOTIFICATION_CATEGORY_INFO[category];
                return (
                  <li key={category} className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <label htmlFor={`pref-${category}`} className="text-label text-foreground">
                        {info.label}
                      </label>
                      <p className="text-sm text-muted-foreground">{info.hint}</p>
                    </div>
                    <Switch
                      id={`pref-${category}`}
                      checked={prefs.data?.[category] ?? true}
                      disabled={!prefs.data || updatePrefs.isPending}
                      onCheckedChange={(checked) =>
                        updatePrefs.mutate(
                          { [category]: checked },
                          { onError: (e) => toast.error(errorMessage(e)) },
                        )
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </PageContainer>
  );
}
