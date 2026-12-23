import { z } from "zod";

import type { StatusTone } from "@/components/app/status-indicator";
import { apiList } from "@/lib/api";

/** Tasks, matching the Tracleads API (/tasks). */

export const TASK_STATUSES = ["todo", "in_progress", "completed", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const OPEN_TASK_STATUSES = ["todo", "in_progress"] as const satisfies readonly TaskStatus[];
export const isOpenStatus = (status: TaskStatus) => status === "todo" || status === "in_progress";

export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_TYPES = ["task", "call", "meeting", "follow_up"] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const RELATED_KINDS = ["lead", "contact", "company", "deal"] as const;
export type RelatedKind = (typeof RELATED_KINDS)[number];
export type RelatedRef = { kind: RelatedKind; id: string };

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const TASK_STATUS_TONE: Record<TaskStatus, StatusTone> = {
  todo: "info",
  in_progress: "warning",
  completed: "success",
  cancelled: "neutral",
};
export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
};
export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  task: "Task",
  call: "Call",
  meeting: "Meeting",
  follow_up: "Follow-up",
};
export const RELATED_KIND_LABELS: Record<RelatedKind, string> = {
  lead: "Lead",
  contact: "Contact",
  company: "Company",
  deal: "Deal",
};

export type Task = {
  id: string;
  title: string;
  description?: string | null;
  type: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: string | null;
  hasDueTime: boolean;
  endAt?: string | null;
  completedAt: string | null;
  assignedTo: string | null;
  createdBy?: string;
  relatedTo?: { kind?: RelatedKind; id?: string } | null;
  createdAt: string;
  updatedAt?: string;
};

export const taskRelation = (task: Pick<Task, "relatedTo">): RelatedRef | null =>
  task.relatedTo?.kind && task.relatedTo.id
    ? { kind: task.relatedTo.kind, id: task.relatedTo.id }
    : null;

/* ------------------------------ due dates ------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Same rule as the API: a task with a time is due at that time; a date-only task is due at the END of its date (UTC).
 * Date-only tasks are stored as 00:00 UTC of their date, so their date is read in UTC to avoid shifting by timezone.
 */
export function dueMoment(task: Pick<Task, "dueAt" | "hasDueTime">): number | null {
  if (!task.dueAt) return null;
  const t = new Date(task.dueAt).getTime();
  return task.hasDueTime ? t : t + DAY_MS;
}

export const isOverdue = (
  task: Pick<Task, "dueAt" | "hasDueTime" | "status">,
  now = Date.now(),
) => {
  const due = dueMoment(task);
  return due !== null && isOpenStatus(task.status as TaskStatus) && due <= now;
};

export type DueGroup = "overdue" | "today" | "upcoming" | "none";
export const DUE_GROUP_LABELS: Record<DueGroup, string> = {
  overdue: "Overdue",
  today: "Due today",
  upcoming: "Upcoming",
  none: "No due date",
};

/** The calendar date (YYYY-MM-DD) a task falls on, in the viewer's timezone for timed tasks. */
export function dueDateKey(task: Pick<Task, "dueAt" | "hasDueTime">): string | null {
  if (!task.dueAt) return null;
  return task.hasDueTime ? localDateKey(new Date(task.dueAt)) : task.dueAt.slice(0, 10);
}

export function localDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dueGroup(task: Task, now = new Date()): DueGroup {
  const key = dueDateKey(task);
  if (!key) return "none";
  if (isOverdue(task, now.getTime())) return "overdue";
  return key === localDateKey(now) ? "today" : "upcoming";
}

export function formatDue(task: Pick<Task, "dueAt" | "hasDueTime">): string {
  if (!task.dueAt) return "No due date";
  const date = new Date(task.dueAt);
  if (task.hasDueTime) {
    return date.toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/* -------------------------------- forms -------------------------------- */

export const taskFieldsSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Enter a task title.")
      .max(150, "Title must be 150 characters or fewer."),
    description: z.string().trim().max(5000, "Description must be 5000 characters or fewer."),
    type: z.enum(TASK_TYPES),
    status: z.enum(TASK_STATUSES),
    priority: z.enum(TASK_PRIORITIES),
    dueDate: z
      .string()
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid due date."),
    dueTime: z.string().refine((v) => v === "" || /^\d{2}:\d{2}$/.test(v), "Enter a valid time."),
    assignedTo: z.string(),
    relatedKind: z.string(),
    relatedId: z.string(),
  })
  .refine((v) => !(v.dueTime && !v.dueDate), {
    message: "Choose a due date to set a time.",
    path: ["dueTime"],
  })
  .refine((v) => !(v.relatedKind && !v.relatedId), {
    message: "Choose the record to link.",
    path: ["relatedId"],
  });
export type TaskFields = z.infer<typeof taskFieldsSchema>;

export const EMPTY_TASK: TaskFields = {
  title: "",
  description: "",
  type: "task",
  status: "todo",
  priority: "normal",
  dueDate: "",
  dueTime: "",
  assignedTo: "",
  relatedKind: "",
  relatedId: "",
};

const pad = (n: number) => String(n).padStart(2, "0");

export function taskToFields(task: Task): TaskFields {
  let dueDate = "";
  let dueTime = "";
  if (task.dueAt) {
    if (task.hasDueTime) {
      const d = new Date(task.dueAt);
      dueDate = localDateKey(d);
      dueTime = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } else {
      dueDate = task.dueAt.slice(0, 10);
    }
  }
  const relation = taskRelation(task);
  return {
    title: task.title,
    description: task.description ?? "",
    type: task.type,
    status: task.status,
    priority: task.priority,
    dueDate,
    dueTime,
    assignedTo: task.assignedTo ?? "",
    relatedKind: relation?.kind ?? "",
    relatedId: relation?.id ?? "",
  };
}

/** Date-only tasks are sent as YYYY-MM-DD; tasks with a time as a full UTC timestamp. */
export function toTaskBody(f: TaskFields, canAssign = true) {
  const blank = (s: string) => (s.trim() ? s.trim() : null);
  const hasDueTime = Boolean(f.dueDate && f.dueTime);
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    type: f.type,
    status: f.status,
    priority: f.priority,
    dueAt: f.dueDate
      ? hasDueTime
        ? new Date(`${f.dueDate}T${f.dueTime}`).toISOString()
        : f.dueDate
      : null,
    hasDueTime,
    relatedTo: f.relatedKind && f.relatedId ? { kind: f.relatedKind, id: f.relatedId } : null,
    ...(canAssign ? { assignedTo: blank(f.assignedTo) } : {}),
  };
}

export function changedTaskFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) => JSON.stringify(before[key]) !== JSON.stringify(value),
    ),
  ) as Partial<T>;
}

/* ------------------------------ list search ------------------------------ */

export const TASK_VIEWS = ["open", "completed", "all"] as const;
export type TaskView = (typeof TASK_VIEWS)[number];
export const TASK_VIEW_LABELS: Record<TaskView, string> = {
  open: "Open",
  completed: "Closed",
  all: "All",
};

export const tasksSearchSchema = z.object({
  q: z.string().max(100).optional().catch(undefined),
  view: z.enum(TASK_VIEWS).optional().catch(undefined),
  priority: z.enum(TASK_PRIORITIES).optional().catch(undefined),
  type: z.enum(TASK_TYPES).optional().catch(undefined),
  assignee: z.string().max(60).optional().catch(undefined),
  task: z.string().max(40).optional().catch(undefined), // opens this task
});
export type TasksSearch = z.infer<typeof tasksSearchSchema>;

const TASK_LIMIT = 500;

/** Loads tasks across pages (the API caps each page at 100). Grouping by due date needs the whole set. */
export async function allTasks(filters: {
  view?: TaskView;
  q?: string | undefined;
  priority?: string | undefined;
  type?: string | undefined;
  assignee?: string | undefined;
}) {
  const status =
    filters.view === "completed"
      ? "completed,cancelled"
      : filters.view === "all"
        ? undefined
        : "todo,in_progress";
  const records: Task[] = [];
  let page = 1;
  let total = 0;
  while (records.length < TASK_LIMIT) {
    const result = await apiList<Task>("/tasks", {
      page,
      limit: 100,
      status,
      q: filters.q,
      priority: filters.priority,
      type: filters.type,
      assignedTo: filters.assignee,
      sort: "dueAt",
    });
    total = result.meta.total;
    records.push(...result.data);
    if (records.length >= total || result.data.length === 0) break;
    page += 1;
  }
  return { tasks: records, total, truncated: total > records.length };
}

/** Open tasks first by due moment (undated last); closed tasks by most recent. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const ao = isOpenStatus(a.status);
    const bo = isOpenStatus(b.status);
    if (ao !== bo) return ao ? -1 : 1;
    if (!ao)
      return (
        new Date(b.completedAt ?? b.updatedAt ?? b.createdAt).getTime() -
        new Date(a.completedAt ?? a.updatedAt ?? a.createdAt).getTime()
      );
    const ad = dueMoment(a);
    const bd = dueMoment(b);
    if (ad === null && bd === null) return 0;
    if (ad === null) return 1;
    if (bd === null) return -1;
    return ad - bd;
  });
}
