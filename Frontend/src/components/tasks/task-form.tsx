import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";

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
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/contexts/workspace";
import { apiList } from "@/lib/api";
import { useTeamMembers } from "@/lib/team-api";
import {
  RELATED_KINDS,
  RELATED_KIND_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  TASK_TYPES,
  TASK_TYPE_LABELS,
  taskFieldsSchema,
  type RelatedKind,
  type TaskFields,
} from "@/lib/tasks";

type Errors = Record<string, string | undefined>;
const NONE = "none";

function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span className="text-destructive"> *</span>
        ) : (
          <span className="font-normal text-muted-foreground"> (optional)</span>
        )}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const ENDPOINT: Record<RelatedKind, string> = {
  lead: "/leads",
  contact: "/contacts",
  company: "/companies",
  deal: "/deals",
};

/** Records of one kind to link a task to (first 100, by name). */
function useRecordOptions(kind: RelatedKind | "") {
  return useQuery({
    queryKey: ["record-options", kind],
    enabled: Boolean(kind),
    staleTime: 30_000,
    queryFn: async () => {
      const result = await apiList<{ id: string; name?: string; title?: string }>(
        ENDPOINT[kind as RelatedKind],
        { limit: 100, sort: kind === "deal" ? undefined : "name" },
      );
      return {
        options: result.data.map((r) => ({ id: r.id, label: r.name ?? r.title ?? "Untitled" })),
        total: result.meta.total,
      };
    },
  });
}

type TaskFormProps = {
  initial: TaskFields;
  submitting: boolean;
  submitLabel: string;
  serverErrors?: Record<string, string>;
  canAssign: boolean;
  /** Hides the record picker (task created from a record page). */
  lockRelation?: boolean;
  showStatus?: boolean;
  onSubmit: (values: TaskFields) => void;
  onCancel?: () => void;
};

export function TaskForm({
  initial,
  submitting,
  submitLabel,
  serverErrors = {},
  canAssign,
  lockRelation,
  showStatus,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const { user } = useWorkspace();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const team = useTeamMembers(canAssign);
  const records = useRecordOptions((values.relatedKind as RelatedKind) || "");
  const shown = { ...serverErrors, ...errors } as Errors;

  const set = (key: keyof TaskFields, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const aria = (key: keyof TaskFields) =>
    shown[key] ? { "aria-invalid": true as const, "aria-describedby": `task-${key}-error` } : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = taskFieldsSchema.safeParse(values);
    if (!result.success) {
      const next: Errors = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0]);
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    onSubmit(result.data);
  }

  const members = team.data ?? [];
  const assigneeOptions = members.some((m) => m.id === user.id)
    ? members
    : [{ id: user.id, name: `${user.name} (you)` }, ...members];

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field id="task-title" label="Title" required error={shown["title"]}>
        <Input
          id="task-title"
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          autoComplete="off"
          {...aria("title")}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="task-type" label="Type" required>
          <Select value={values.type} onValueChange={(v) => set("type", v)}>
            <SelectTrigger id="task-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {TASK_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="task-priority" label="Priority" required>
          <Select value={values.priority} onValueChange={(v) => set("priority", v)}>
            <SelectTrigger id="task-priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {TASK_PRIORITY_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="task-due-date" label="Due date" error={shown["dueDate"]}>
          <Input
            id="task-due-date"
            type="date"
            value={values.dueDate}
            onChange={(e) => set("dueDate", e.target.value)}
            {...aria("dueDate")}
          />
        </Field>
        <Field id="task-due-time" label="Due time" error={shown["dueTime"]}>
          <Input
            id="task-due-time"
            type="time"
            value={values.dueTime}
            onChange={(e) => set("dueTime", e.target.value)}
            {...aria("dueTime")}
          />
        </Field>
      </div>

      {showStatus ? (
        <Field id="task-status" label="Status" required>
          <Select value={values.status} onValueChange={(v) => set("status", v)}>
            <SelectTrigger id="task-status">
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
        </Field>
      ) : null}

      {canAssign ? (
        <Field id="task-assignee" label="Assigned to">
          <Select
            value={values.assignedTo || NONE}
            onValueChange={(v) => set("assignedTo", v === NONE ? "" : v)}
          >
            <SelectTrigger id="task-assignee">
              <SelectValue placeholder="Unassigned" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Unassigned</SelectItem>
              {assigneeOptions.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}

      {!lockRelation ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="task-related-kind" label="Linked to">
            <Select
              value={values.relatedKind || NONE}
              onValueChange={(v) =>
                setValues((cur) => ({ ...cur, relatedKind: v === NONE ? "" : v, relatedId: "" }))
              }
            >
              <SelectTrigger id="task-related-kind">
                <SelectValue placeholder="Nothing" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Nothing</SelectItem>
                {RELATED_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {RELATED_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {values.relatedKind ? (
            <Field
              id="task-related-id"
              label={RELATED_KIND_LABELS[values.relatedKind as RelatedKind]}
              required
              error={shown["relatedId"]}
            >
              <Select value={values.relatedId} onValueChange={(v) => set("relatedId", v)}>
                <SelectTrigger id="task-related-id" {...aria("relatedId")}>
                  <SelectValue placeholder={records.isLoading ? "Loading…" : "Choose a record"} />
                </SelectTrigger>
                <SelectContent>
                  {(records.data?.options ?? []).map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {records.isError ? (
                <p className="text-sm text-muted-foreground">Records couldn't load. Try again.</p>
              ) : null}
              {records.data && records.data.total > records.data.options.length ? (
                <p className="text-sm text-muted-foreground">
                  Showing the first {records.data.options.length}. To link another record, create
                  the task from its page.
                </p>
              ) : null}
            </Field>
          ) : null}
        </div>
      ) : null}

      <Field id="task-description" label="Description" error={shown["description"]}>
        <Textarea
          id="task-description"
          rows={4}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          {...aria("description")}
        />
      </Field>

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
