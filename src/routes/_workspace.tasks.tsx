import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { SearchInput } from "@/components/app/search-input";
import { TableSkeleton } from "@/components/app/skeletons";
import { ActiveFilters, FilterSelect, useDebouncedQ } from "@/components/crm/list-kit";
import { PageContainer } from "@/components/layout/page-container";
import { RecordLink } from "@/components/tasks/record-link";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { useInvalidateTasks } from "@/hooks/use-invalidate-tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useWorkspace } from "@/contexts/workspace";
import { api, errorMessage } from "@/lib/api";
import { memberName, useTeamMembers } from "@/lib/team-api";
import {
  allTasks,
  DUE_GROUP_LABELS,
  dueGroup,
  formatDue,
  isOpenStatus,
  sortTasks,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  TASK_TYPES,
  TASK_TYPE_LABELS,
  TASK_VIEWS,
  TASK_VIEW_LABELS,
  taskRelation,
  tasksSearchSchema,
  type DueGroup,
  type Task,
  type TaskStatus,
} from "@/lib/tasks";

export const Route = createFileRoute("/_workspace/tasks")({
  validateSearch: tasksSearchSchema,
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

const GROUP_ORDER: DueGroup[] = ["overdue", "today", "upcoming", "none"];

function TasksPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTasks();
  const { can, user, loading } = useWorkspace();
  const canEdit = can("tasks.edit");
  const canDelete = can("tasks.delete");
  const canAssign = can("leads.assign");
  const view = search.view ?? "open";

  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Task | null>(null);
  const commitQ = useCallback(
    (q: string | undefined) => void navigate({ search: (p) => ({ ...p, q }), replace: true }),
    [navigate],
  );
  const [q, setQ] = useDebouncedQ(search.q, commitQ);
  const update = (patch: Partial<typeof search>) =>
    void navigate({ search: (p) => ({ ...p, ...patch }) });

  const filters = {
    view,
    q: search.q,
    priority: search.priority,
    type: search.type,
    assignee: search.assignee,
  };
  const list = useQuery({
    queryKey: ["tasks", "list", filters],
    queryFn: () => allTasks(filters),
    enabled: !loading && can("tasks.view"),
  });
  const team = useTeamMembers(canAssign);
  const members = team.data ?? [];

  // A task opened by link (?task=id), e.g. from a notification.
  const opened = useQuery({
    queryKey: ["task", search.task],
    queryFn: () => api<Task>(`/tasks/${search.task}`),
    enabled: Boolean(search.task),
    retry: false,
  });
  const editingTask = search.task
    ? (opened.data ?? list.data?.tasks.find((t) => t.id === search.task) ?? null)
    : null;

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) =>
      api<Task>(`/tasks/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: () => invalidate(),
    onError: (error) => {
      toast.error(errorMessage(error));
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/tasks/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Task deleted");
      setRemoving(null);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const groups = useMemo(() => {
    const sorted = sortTasks(list.data?.tasks ?? []);
    const now = new Date();
    const map = new Map<DueGroup | "closed", Task[]>();
    for (const task of sorted) {
      const key = isOpenStatus(task.status) ? dueGroup(task, now) : "closed";
      map.set(key, [...(map.get(key) ?? []), task]);
    }
    return map;
  }, [list.data]);

  if (loading)
    return (
      <PageContainer>
        <TableSkeleton rows={5} columns={4} />
      </PageContainer>
    );
  if (!can("tasks.view")) return <PermissionDenied />;

  const activeFilters = [
    search.q && { key: "q", label: `Search: “${search.q}”` },
    search.priority && {
      key: "priority",
      label: `Priority: ${TASK_PRIORITY_LABELS[search.priority]}`,
    },
    search.type && { key: "type", label: `Type: ${TASK_TYPE_LABELS[search.type]}` },
    search.assignee && {
      key: "assignee",
      label: `Assigned to: ${search.assignee === "me" ? "Me" : memberName(members, search.assignee, user.id)}`,
    },
  ].filter(Boolean) as { key: string; label: string }[];
  const tasks = list.data?.tasks ?? [];
  const sections: { key: DueGroup | "closed"; label: string }[] = [
    ...GROUP_ORDER.map((g) => ({ key: g, label: DUE_GROUP_LABELS[g] })),
    { key: "closed", label: "Closed" },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Tasks"
        description="Follow-ups and to-dos assigned across your team."
        actions={
          canEdit ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Add task
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Task view">
        {TASK_VIEWS.map((v) => (
          <Button
            key={v}
            size="sm"
            variant={view === v ? "default" : "secondary"}
            aria-pressed={view === v}
            onClick={() => update({ view: v === "open" ? undefined : v })}
          >
            {TASK_VIEW_LABELS[v]}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SearchInput
          aria-label="Search tasks"
          placeholder="Search task titles"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <FilterSelect
          label="Priority"
          allLabel="All priorities"
          value={search.priority}
          options={TASK_PRIORITIES.map((p) => [p, TASK_PRIORITY_LABELS[p]] as [string, string])}
          onChange={(priority) => update({ priority: priority as typeof search.priority })}
        />
        <FilterSelect
          label="Type"
          allLabel="All types"
          value={search.type}
          options={TASK_TYPES.map((t) => [t, TASK_TYPE_LABELS[t]] as [string, string])}
          onChange={(type) => update({ type: type as typeof search.type })}
        />
        <FilterSelect
          label="Assignee"
          allLabel="Everyone"
          value={search.assignee}
          options={[
            ["me", "Assigned to me"],
            ...members
              .filter((m) => m.id !== user.id)
              .map((m) => [m.id, m.name] as [string, string]),
          ]}
          onChange={(assignee) => update({ assignee })}
        />
      </div>
      <ActiveFilters
        items={activeFilters}
        onRemove={(key) => update({ [key]: undefined })}
        onReset={() => void navigate({ search: { view: search.view } })}
      />

      {list.isLoading ? (
        <TableSkeleton rows={5} columns={4} />
      ) : list.isError ? (
        <ErrorState
          title="We couldn't load your tasks"
          description={errorMessage(list.error)}
          onRetry={() => void list.refetch()}
        />
      ) : tasks.length === 0 ? (
        activeFilters.length || view !== "open" ? (
          <EmptyState
            icon={ListChecks}
            title="No tasks match"
            description="Try a different view or clear your filters."
            action={
              <Button variant="secondary" onClick={() => void navigate({ search: {} })}>
                Reset
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={ListChecks}
            title="Nothing to do yet"
            description="Create a task to schedule a follow-up or remind a teammate."
            action={
              canEdit ? (
                <Button onClick={() => setCreating(true)}>
                  <Plus />
                  Add task
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="space-y-6">
          {sections.map(({ key, label }) => {
            const rows = groups.get(key);
            if (!rows?.length) return null;
            return (
              <section key={key} aria-label={label} className="space-y-2">
                <h2 className="text-label text-muted-foreground">
                  {label} · {rows.length}
                </h2>
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-soft">
                  {rows.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      assignee={memberName(members, task.assignedTo, user.id)}
                      overdue={key === "overdue"}
                      canEdit={canEdit}
                      canDelete={canDelete}
                      busy={setStatus.isPending && setStatus.variables?.id === task.id}
                      onOpen={() => update({ task: task.id })}
                      onStatus={(status) => setStatus.mutate({ id: task.id, status })}
                      onDelete={() => setRemoving(task)}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
          {list.data?.truncated ? (
            <p className="text-sm text-muted-foreground">
              Showing the first {tasks.length} of {list.data.total} tasks. Use the filters to narrow
              the list.
            </p>
          ) : null}
        </div>
      )}

      <TaskSheet open={creating} onOpenChange={setCreating} />
      <TaskSheet
        open={Boolean(search.task && editingTask)}
        onOpenChange={(o) => {
          if (!o) update({ task: undefined });
        }}
        task={editingTask}
      />
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => {
          if (!o) setRemoving(null);
        }}
        title="Delete this task?"
        description="This permanently removes the task for everyone in your workspace."
        confirmLabel="Delete task"
        tone="destructive"
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </PageContainer>
  );
}

function TaskRow({
  task,
  assignee,
  overdue,
  canEdit,
  canDelete,
  busy,
  onOpen,
  onStatus,
  onDelete,
}: {
  task: Task;
  assignee: string;
  overdue: boolean;
  canEdit: boolean;
  canDelete: boolean;
  busy: boolean;
  onOpen: () => void;
  onStatus: (s: TaskStatus) => void;
  onDelete: () => void;
}) {
  const open = isOpenStatus(task.status);
  const relation = taskRelation(task);
  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3 sm:flex-nowrap sm:items-center">
      <Checkbox
        checked={task.status === "completed"}
        disabled={!canEdit || busy}
        aria-label={
          task.status === "completed" ? `Reopen task ${task.title}` : `Complete task ${task.title}`
        }
        onCheckedChange={(checked) => onStatus(checked ? "completed" : "todo")}
        className="mt-1 sm:mt-0"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <button
          type="button"
          onClick={onOpen}
          className={`block max-w-full truncate text-left text-label hover:text-primary-deep hover:underline ${open ? "text-foreground" : "text-muted-foreground line-through"}`}
        >
          {task.title}
        </button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className={overdue ? "font-medium text-destructive" : undefined}>
            {formatDue(task)}
          </span>
          <span aria-hidden>·</span>
          <span>{TASK_TYPE_LABELS[task.type]}</span>
          <span aria-hidden>·</span>
          <span>{assignee}</span>
          {relation ? <RecordLink relation={relation} /> : null}
        </div>
      </div>
      <Badge
        variant={
          task.priority === "high" ? "destructive" : task.priority === "low" ? "neutral" : "default"
        }
      >
        {TASK_PRIORITY_LABELS[task.priority]}
      </Badge>
      <div className="w-36 shrink-0">
        <Select
          value={task.status}
          disabled={!canEdit || busy}
          onValueChange={(v) => onStatus(v as TaskStatus)}
        >
          <SelectTrigger aria-label={`Status of ${task.title}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TASK_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {TASK_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {canEdit ? (
        <Button variant="ghost" size="icon-sm" onClick={onOpen} aria-label={`Edit ${task.title}`}>
          <Pencil />
        </Button>
      ) : null}
      {canDelete ? (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onDelete}
          aria-label={`Delete ${task.title}`}
        >
          <Trash2 />
        </Button>
      ) : null}
    </li>
  );
}
