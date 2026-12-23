import { addDays, addMonths, addWeeks, format, startOfMonth, startOfWeek } from "date-fns";
import { z } from "zod";

import {
  localDateKey,
  type RelatedRef,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from "@/lib/tasks";

/** One item on the calendar: a task with a due date, or a scheduled follow-up/meeting logged as an activity. */
export type CalendarEntry = {
  id: string;
  source: "task" | "activity";
  type: TaskType | "note" | "call" | "meeting" | "email" | "follow_up";
  title: string;
  status: TaskStatus | null;
  priority: TaskPriority | null;
  start: string;
  end: string | null;
  hasTime: boolean;
  assignedTo: string | null;
  relatedTo: RelatedRef | null;
};

export const CALENDAR_VIEWS = ["month", "week"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export const calendarSearchSchema = z.object({
  view: z.enum(CALENDAR_VIEWS).optional().catch(undefined),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  assignee: z.string().max(60).optional().catch(undefined),
});
export type CalendarSearch = z.infer<typeof calendarSearchSchema>;

const WEEK = { weekStartsOn: 1 } as const; // weeks run Monday to Sunday

/** Parses YYYY-MM-DD as a local date (never as UTC, which would shift the day). */
export function parseDateKey(key: string | undefined, fallback = new Date()): Date {
  if (!key) return fallback;
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y!, (m ?? 1) - 1, d ?? 1);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

/** The days shown: a full 6-week grid for a month, 7 days for a week. */
export function visibleDays(view: CalendarView, anchor: Date): Date[] {
  const first =
    view === "month" ? startOfWeek(startOfMonth(anchor), WEEK) : startOfWeek(anchor, WEEK);
  return Array.from({ length: view === "month" ? 42 : 7 }, (_, i) => addDays(first, i));
}

/**
 * Query window for the API. Padded by a day on each side because date-only tasks are stored at 00:00 UTC,
 * which can fall just outside a local-time window; the page then filters entries to the visible days.
 */
export function windowFor(days: Date[]): { from: string; to: string } {
  const from = addDays(days[0]!, -1);
  const to = addDays(days[days.length - 1]!, 2);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function shift(view: CalendarView, anchor: Date, direction: 1 | -1): Date {
  return view === "month" ? addMonths(anchor, direction) : addWeeks(anchor, direction);
}

/** The calendar day an entry belongs to. Entries without a time of day keep the date they were saved with. */
export function entryDateKey(entry: Pick<CalendarEntry, "start" | "hasTime" | "source">): string {
  return entry.hasTime ? localDateKey(new Date(entry.start)) : entry.start.slice(0, 10);
}

export function groupByDay(entries: CalendarEntry[]): Map<string, CalendarEntry[]> {
  const map = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const key = entryDateKey(entry);
    map.set(key, [...(map.get(key) ?? []), entry]);
  }
  for (const list of map.values()) {
    // All-day entries first, then by time.
    list.sort(
      (a, b) =>
        Number(a.hasTime) - Number(b.hasTime) ||
        new Date(a.start).getTime() - new Date(b.start).getTime(),
    );
  }
  return map;
}

export const entryTime = (entry: CalendarEntry) =>
  entry.hasTime ? format(new Date(entry.start), "p") : "All day";

export function rangeLabel(view: CalendarView, anchor: Date, days: Date[]): string {
  if (view === "month") return format(anchor, "MMMM yyyy");
  const first = days[0]!;
  const last = days[days.length - 1]!;
  return first.getMonth() === last.getMonth()
    ? `${format(first, "d")} – ${format(last, "d MMMM yyyy")}`
    : `${format(first, "d MMM")} – ${format(last, "d MMM yyyy")}`;
}
