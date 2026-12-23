import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format, isSameMonth } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/workspace";
import { api, errorMessage } from "@/lib/api";
import {
  calendarSearchSchema,
  entryTime,
  groupByDay,
  parseDateKey,
  rangeLabel,
  shift,
  visibleDays,
  windowFor,
  type CalendarEntry,
  type CalendarView,
} from "@/lib/calendar";
import { isOverdue, localDateKey, type Task } from "@/lib/tasks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_workspace/calendar")({
  validateSearch: calendarSearchSchema,
  head: () => ({
    meta: [
      { title: "Calendar — Tracleads" },
      {
        name: "description",
        content: "Plan follow-ups, meetings and deadlines on your Tracleads calendar.",
      },
      { property: "og:title", content: "Calendar — Tracleads" },
      {
        property: "og:description",
        content: "Plan follow-ups, meetings and deadlines on your Tracleads calendar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CalendarPage,
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function CalendarPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { can, loading } = useWorkspace();
  const view: CalendarView = search.view ?? "month";
  const anchor = parseDateKey(search.date);
  const days = useMemo(() => visibleDays(view, anchor), [view, search.date]); // eslint-disable-line react-hooks/exhaustive-deps
  const range = useMemo(() => windowFor(days), [days]);
  const todayKey = localDateKey(new Date());

  const [creatingOn, setCreatingOn] = useState<string | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);

  const entries = useQuery({
    queryKey: ["calendar", range.from, range.to, search.assignee],
    queryFn: () =>
      api<CalendarEntry[]>("/calendar", {
        query: { from: range.from, to: range.to, assignedTo: search.assignee },
      }),
    enabled: !loading && can("calendar.view"),
  });
  const openTask = useQuery({
    queryKey: ["task", openTaskId],
    queryFn: () => api<Task>(`/tasks/${openTaskId}`),
    enabled: Boolean(openTaskId),
  });

  const byDay = useMemo(() => groupByDay(entries.data ?? []), [entries.data]);
  const go = (patch: Partial<typeof search>) =>
    void navigate({ search: (p) => ({ ...p, ...patch }) });
  const setDate = (d: Date) => go({ date: localDateKey(d) });

  const openEntry = (entry: CalendarEntry) => {
    if (entry.source === "task") return setOpenTaskId(entry.id);
    const rel = entry.relatedTo;
    if (!rel) return;
    const target = {
      lead: "/leads/$leadId",
      contact: "/contacts/$contactId",
      company: "/companies/$companyId",
      deal: "/deals/$dealId",
    }[rel.kind];
    void navigate({ to: target, params: { [`${rel.kind}Id`]: rel.id } } as never);
  };

  if (loading)
    return (
      <PageContainer>
        <Skeleton className="h-96 w-full rounded-xl" />
      </PageContainer>
    );
  if (!can("calendar.view")) return <PermissionDenied />;

  const total = (entries.data ?? []).filter((e) =>
    days.some((d) => localDateKey(d) === byDayKey(e)),
  ).length;

  return (
    <PageContainer>
      <PageHeader
        title="Calendar"
        description="Tasks, follow-ups and meetings by date."
        actions={
          can("tasks.edit") ? (
            <Button onClick={() => setCreatingOn(localDateKey(anchor))}>
              <Plus />
              Add task
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={view === "month" ? "Previous month" : "Previous week"}
            onClick={() => setDate(shift(view, anchor, -1))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={view === "month" ? "Next month" : "Next week"}
            onClick={() => setDate(shift(view, anchor, 1))}
          >
            <ChevronRight />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => go({ date: undefined })}>
            Today
          </Button>
          <h2 className="ml-1 text-section-title text-foreground" aria-live="polite">
            {rangeLabel(view, anchor, days)}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={search.assignee === "me" ? "default" : "secondary"}
            aria-pressed={search.assignee === "me"}
            onClick={() => go({ assignee: search.assignee === "me" ? undefined : "me" })}
          >
            Only mine
          </Button>
          <div className="flex gap-1" role="group" aria-label="Calendar view">
            {(["month", "week"] as const).map((v) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? "default" : "secondary"}
                aria-pressed={view === v}
                onClick={() => go({ view: v === "month" ? undefined : v })}
              >
                {v === "month" ? "Month" : "Week"}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {entries.isError ? (
        <ErrorState
          title="We couldn't load the calendar"
          description={errorMessage(entries.error)}
          onRetry={() => void entries.refetch()}
        />
      ) : (
        <>
          {entries.isLoading ? (
            <Skeleton className="h-96 w-full rounded-xl" />
          ) : view === "month" ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
              <div className="grid grid-cols-7 border-b border-border bg-muted/30 text-center text-xs font-medium text-muted-foreground">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="py-2">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {days.map((day) => {
                  const key = localDateKey(day);
                  const list = byDay.get(key) ?? [];
                  const inMonth = isSameMonth(day, anchor);
                  return (
                    <div
                      key={key}
                      className={cn(
                        "min-h-24 border-b border-r border-border p-1.5 [&:nth-child(7n)]:border-r-0 sm:min-h-28",
                        !inMonth && "bg-muted/20",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => go({ view: "week", date: key })}
                        aria-label={`${format(day, "EEEE d MMMM")}${list.length ? `, ${list.length} item${list.length === 1 ? "" : "s"}` : ""}`}
                        className={cn(
                          "mb-1 flex size-6 items-center justify-center rounded-full text-xs hover:bg-muted",
                          key === todayKey
                            ? "bg-primary font-semibold text-primary-foreground hover:bg-primary"
                            : inMonth
                              ? "text-foreground"
                              : "text-muted-foreground",
                        )}
                      >
                        {format(day, "d")}
                      </button>
                      <div className="hidden space-y-1 sm:block">
                        {list.slice(0, 3).map((e) => (
                          <EntryChip key={`${e.source}-${e.id}`} entry={e} onOpen={openEntry} />
                        ))}
                        {list.length > 3 ? (
                          <button
                            type="button"
                            onClick={() => go({ view: "week", date: key })}
                            className="px-1 text-xs text-muted-foreground hover:text-foreground"
                          >
                            +{list.length - 3} more
                          </button>
                        ) : null}
                      </div>
                      {list.length ? (
                        <span className="ml-1 inline-block rounded-full bg-primary-soft px-1.5 text-xs text-primary-deep sm:hidden">
                          {list.length}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-7">
              {days.map((day) => {
                const key = localDateKey(day);
                const list = byDay.get(key) ?? [];
                return (
                  <section
                    key={key}
                    aria-label={format(day, "EEEE d MMMM")}
                    className={cn(
                      "min-h-32 rounded-xl border bg-card p-3 shadow-soft",
                      key === todayKey ? "border-primary" : "border-border",
                    )}
                  >
                    <header className="mb-2 flex items-center justify-between">
                      <h3
                        className={cn(
                          "text-label",
                          key === todayKey ? "text-primary-deep" : "text-foreground",
                        )}
                      >
                        {format(day, "EEE d")}
                      </h3>
                      {can("tasks.edit") ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Add task on ${format(day, "d MMMM")}`}
                          onClick={() => setCreatingOn(key)}
                        >
                          <Plus />
                        </Button>
                      ) : null}
                    </header>
                    <div className="space-y-1.5">
                      {list.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Nothing scheduled</p>
                      ) : (
                        list.map((e) => (
                          <EntryChip
                            key={`${e.source}-${e.id}`}
                            entry={e}
                            onOpen={openEntry}
                            showTime
                          />
                        ))
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
          {!entries.isLoading && total === 0 ? (
            <EmptyState
              variant="bare"
              icon={CalendarDays}
              title="Nothing scheduled in this period"
              description="Tasks with a due date and scheduled follow-ups show up here."
              className="py-8"
            />
          ) : null}
        </>
      )}

      <TaskSheet
        open={creatingOn !== null}
        onOpenChange={(o) => {
          if (!o) setCreatingOn(null);
        }}
        {...(creatingOn ? { initialDate: creatingOn } : {})}
      />
      <TaskSheet
        open={Boolean(openTaskId && openTask.data)}
        onOpenChange={(o) => {
          if (!o) setOpenTaskId(null);
        }}
        task={openTask.data ?? null}
      />
    </PageContainer>
  );
}

const byDayKey = (e: CalendarEntry) =>
  e.hasTime ? localDateKey(new Date(e.start)) : e.start.slice(0, 10);

function EntryChip({
  entry,
  onOpen,
  showTime,
}: {
  entry: CalendarEntry;
  onOpen: (e: CalendarEntry) => void;
  showTime?: boolean;
}) {
  const done = entry.status === "completed" || entry.status === "cancelled";
  const late =
    entry.source === "task" &&
    entry.status &&
    isOverdue({ dueAt: entry.start, hasDueTime: entry.hasTime, status: entry.status });
  const clickable = entry.source === "task" || Boolean(entry.relatedTo);
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={() => onOpen(entry)}
      className={cn(
        "block w-full truncate rounded-md px-1.5 py-1 text-left text-xs transition-colors",
        entry.source === "activity"
          ? "bg-success-soft text-foreground hover:bg-success-soft/70"
          : late
            ? "bg-destructive-soft text-destructive hover:bg-destructive-soft/70"
            : "bg-primary-soft text-primary-deep hover:bg-primary-soft/70",
        done && "line-through opacity-60",
      )}
      title={entry.title}
    >
      {showTime ? <span className="mr-1 font-medium">{entryTime(entry)}</span> : null}
      {entry.title}
    </button>
  );
}
