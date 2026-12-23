import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarClock, ListChecks, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Timeline, TimelineItem } from "@/components/app/timeline-item";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/contexts/workspace";
import {
  ACTIVITY_ICONS,
  ACTIVITY_LABELS,
  activityFieldsSchema,
  canSchedule,
  EMPTY_ACTIVITY,
  MANUAL_ACTIVITY_TYPES,
  toActivityBody,
  type Activity,
  type ActivityFields,
} from "@/lib/activities";
import { api, apiList, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";
import {
  formatDue,
  isOpenStatus,
  isOverdue,
  TASK_PRIORITY_LABELS,
  type RelatedRef,
  type Task,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const PAGE = 15;

/**
 * Tasks and the activity timeline for one lead, contact, company or deal.
 * `variant="card"` wraps it in a card (lead page); otherwise it is a flat section with a top rule.
 */
export function RecordActivity({
  kind,
  id,
  variant = "flat",
}: RelatedRef & { variant?: "flat" | "card" }) {
  const wrapper =
    variant === "card"
      ? "space-y-8 rounded-xl border border-border bg-card p-5 shadow-soft"
      : "space-y-8 border-t border-border pt-5";
  return (
    <section aria-label="Tasks and activity" className={wrapper}>
      <RecordTasks kind={kind} id={id} />
      <RecordTimeline kind={kind} id={id} />
    </section>
  );
}

function RecordTasks({ kind, id }: RelatedRef) {
  const { can } = useWorkspace();
  const [adding, setAdding] = useState(false);
  const tasks = useQuery({
    queryKey: ["record-tasks", kind, id],
    queryFn: () =>
      apiList<Task>("/tasks", {
        "relatedTo.id": id,
        status: "todo,in_progress",
        limit: 20,
        sort: "dueAt",
      }),
  });
  const rows = tasks.data?.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-section-title text-foreground">
          Open tasks{tasks.data ? ` (${tasks.data.meta.total})` : ""}
        </h2>
        {can("tasks.edit") ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            <Plus />
            Add task
          </Button>
        ) : null}
      </div>
      {tasks.isLoading ? (
        <Skeleton className="h-10 w-full rounded" />
      ) : tasks.isError ? (
        <p className="text-sm text-muted-foreground">
          Tasks couldn't load.{" "}
          <button className="text-primary-deep underline" onClick={() => void tasks.refetch()}>
            Try again
          </button>
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No open tasks for this record.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((t) => (
            <li
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <ListChecks className="size-4 shrink-0 text-primary" />
                <Link
                  to="/tasks"
                  search={{ task: t.id }}
                  className="truncate text-sm font-medium text-foreground hover:text-primary-deep hover:underline"
                >
                  {t.title}
                </Link>
              </span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className={cn(
                    isOpenStatus(t.status) && isOverdue(t) && "font-medium text-destructive",
                  )}
                >
                  {formatDue(t)}
                </span>
                <Badge variant={t.priority === "high" ? "destructive" : "neutral"}>
                  {TASK_PRIORITY_LABELS[t.priority]}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      <TaskSheet open={adding} onOpenChange={setAdding} relation={{ kind, id }} />
    </div>
  );
}

function RecordTimeline({ kind, id }: RelatedRef) {
  const { can, user } = useWorkspace();
  const queryClient = useQueryClient();
  const team = useTeamMembers(can("leads.assign"));
  const [logging, setLogging] = useState(false);
  const [removing, setRemoving] = useState<Activity | null>(null);

  const feed = useInfiniteQuery({
    queryKey: ["activities", kind, id],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      apiList<Activity>("/activities", {
        relatedKind: kind,
        relatedId: id,
        page: pageParam,
        limit: PAGE,
      }),
    getNextPageParam: (last) =>
      last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined,
  });
  const refresh = () =>
    Promise.all(
      ["activities", "calendar", "dashboard"].map((k) =>
        queryClient.invalidateQueries({ queryKey: [k] }),
      ),
    );

  const create = useMutation({
    mutationFn: (values: ActivityFields) =>
      api<Activity>("/activities", { method: "POST", body: toActivityBody(values, { kind, id }) }),
    onSuccess: async () => {
      await refresh();
      toast.success("Activity logged");
      setLogging(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (activityId: string) =>
      api<void>(`/activities/${activityId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await refresh();
      toast.success("Activity deleted");
      setRemoving(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const items = feed.data?.pages.flatMap((p) => p.data) ?? [];
  const members = team.data ?? [];
  const who = (a: Activity) =>
    !a.actorId
      ? null
      : a.actorId === user.id
        ? "You"
        : (members.find((m) => m.id === a.actorId)?.name ?? "A teammate");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-section-title text-foreground">Activity</h2>
        {can("tasks.edit") && !logging ? (
          <Button size="sm" onClick={() => setLogging(true)}>
            <Plus />
            Log activity
          </Button>
        ) : null}
      </div>

      {logging ? (
        <ActivityForm
          submitting={create.isPending}
          onSubmit={(v) => create.mutate(v)}
          onCancel={() => setLogging(false)}
        />
      ) : null}

      {feed.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-full rounded" />
          ))}
        </div>
      ) : feed.isError ? (
        <p className="text-sm text-muted-foreground">
          Activity couldn't load.{" "}
          <button className="text-primary-deep underline" onClick={() => void feed.refetch()}>
            Try again
          </button>
        </p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No activity yet. Log a call, meeting or note to start the history.
        </p>
      ) : (
        <>
          <Timeline>
            {items.map((a, index) => {
              const Icon =
                a.type === "follow_up" || a.type === "meeting"
                  ? a.scheduledAt
                    ? CalendarClock
                    : ACTIVITY_ICONS[a.type]
                  : ACTIVITY_ICONS[a.type];
              const author = who(a);
              const canDelete =
                a.type !== "system" &&
                can("tasks.edit") &&
                (a.actorId === user.id || can("leads.assign"));
              return (
                <TimelineItem
                  key={a.id}
                  icon={Icon}
                  title={
                    a.type === "system" ? a.summary : `${ACTIVITY_LABELS[a.type]}: ${a.summary}`
                  }
                  {...(a.body ? { description: a.body } : {})}
                  timestamp={formatDate(a.occurredAt, true)}
                  last={index === items.length - 1 && !feed.hasNextPage}
                >
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {author ? <span>{author}</span> : null}
                    {a.scheduledAt ? (
                      <Badge variant="default">Scheduled {formatDate(a.scheduledAt, true)}</Badge>
                    ) : null}
                    {canDelete ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => setRemoving(a)}
                        aria-label={`Delete activity ${a.summary}`}
                      >
                        <Trash2 className="size-3.5" />
                        Delete
                      </Button>
                    ) : null}
                  </div>
                </TimelineItem>
              );
            })}
          </Timeline>
          {feed.hasNextPage ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={feed.isFetchingNextPage}
              onClick={() => void feed.fetchNextPage()}
            >
              {feed.isFetchingNextPage ? "Loading…" : "Show older activity"}
            </Button>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => {
          if (!o) setRemoving(null);
        }}
        title="Delete this activity?"
        description="It will be removed from the history for everyone in your workspace."
        confirmLabel="Delete activity"
        tone="destructive"
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}

function ActivityForm({
  submitting,
  onSubmit,
  onCancel,
}: {
  submitting: boolean;
  onSubmit: (v: ActivityFields) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<ActivityFields>(EMPTY_ACTIVITY);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const set = (key: keyof ActivityFields, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = activityFieldsSchema.safeParse(values);
    if (!result.success) {
      const next: Record<string, string | undefined> = {};
      for (const issue of result.error.issues)
        if (!next[String(issue.path[0])]) next[String(issue.path[0])] = issue.message;
      setErrors(next);
      return;
    }
    onSubmit(result.data);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4 rounded-lg border border-border bg-muted/20 p-4"
    >
      <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="activity-type">Type</Label>
          <Select value={values.type} onValueChange={(v) => set("type", v)}>
            <SelectTrigger id="activity-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MANUAL_ACTIVITY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {ACTIVITY_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-summary">
            Summary <span className="text-destructive">*</span>
          </Label>
          <Input
            id="activity-summary"
            value={values.summary}
            onChange={(e) => set("summary", e.target.value)}
            autoComplete="off"
            aria-invalid={Boolean(errors["summary"])}
          />
          {errors["summary"] ? (
            <p role="alert" className="text-sm text-destructive">
              {errors["summary"]}
            </p>
          ) : null}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="activity-body">
          Details <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="activity-body"
          rows={3}
          value={values.body}
          onChange={(e) => set("body", e.target.value)}
        />
        {errors["body"] ? (
          <p role="alert" className="text-sm text-destructive">
            {errors["body"]}
          </p>
        ) : null}
      </div>
      {canSchedule(values.type) ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="activity-date">
              Schedule for <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="activity-date"
              type="date"
              value={values.scheduledDate}
              onChange={(e) => set("scheduledDate", e.target.value)}
            />
            {errors["scheduledDate"] ? (
              <p role="alert" className="text-sm text-destructive">
                {errors["scheduledDate"]}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-time">Time</Label>
            <Input
              id="activity-time"
              type="time"
              value={values.scheduledTime}
              onChange={(e) => set("scheduledTime", e.target.value)}
              disabled={!values.scheduledDate}
            />
            <p className="text-xs text-muted-foreground">
              Scheduled items appear on the calendar. Defaults to 9:00.
            </p>
          </div>
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Log activity"}
        </Button>
      </div>
    </form>
  );
}
