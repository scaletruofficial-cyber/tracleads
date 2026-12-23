import { describe, expect, it } from "vitest";

import {
  ACTIVITY_LABELS,
  activityFieldsSchema,
  canSchedule,
  EMPTY_ACTIVITY,
  toActivityBody,
} from "./activities";
import {
  entryDateKey,
  groupByDay,
  parseDateKey,
  shift,
  visibleDays,
  windowFor,
  type CalendarEntry,
} from "./calendar";
import { formatMoneyMap } from "./dashboard";
import { notificationTarget, timeAgo } from "./notifications";
import {
  changedTaskFields,
  dueGroup,
  dueMoment,
  EMPTY_TASK,
  isOverdue,
  sortTasks,
  taskFieldsSchema,
  taskToFields,
  toTaskBody,
  type Task,
} from "./tasks";

const base: Task = {
  id: "t1",
  title: "Call client",
  type: "call",
  status: "todo",
  priority: "normal",
  dueAt: null,
  hasDueTime: false,
  completedAt: null,
  assignedTo: null,
  createdAt: "2026-12-01T00:00:00Z",
};

describe("Sprint 7 task rules", () => {
  it("requires a title and a date before a time", () => {
    expect(taskFieldsSchema.safeParse({ ...EMPTY_TASK, title: " " }).success).toBe(false);
    expect(
      taskFieldsSchema.safeParse({ ...EMPTY_TASK, title: "x", dueTime: "09:00" }).success,
    ).toBe(false);
    expect(
      taskFieldsSchema.safeParse({ ...EMPTY_TASK, title: "x", relatedKind: "deal" }).success,
    ).toBe(false);
    expect(
      taskFieldsSchema.safeParse({
        ...EMPTY_TASK,
        title: "x",
        dueDate: "2026-12-30",
        dueTime: "09:00",
      }).success,
    ).toBe(true);
  });

  it("sends a date-only task as a plain date with no time", () => {
    const body = toTaskBody({ ...EMPTY_TASK, title: "Quote", dueDate: "2026-12-30" });
    expect(body.dueAt).toBe("2026-12-30");
    expect(body.hasDueTime).toBe(false);
  });

  it("sends a timed task as a full timestamp", () => {
    const body = toTaskBody({
      ...EMPTY_TASK,
      title: "Quote",
      dueDate: "2026-12-30",
      dueTime: "14:30",
    });
    expect(body.hasDueTime).toBe(true);
    expect(new Date(body.dueAt as string).getTime()).toBe(new Date("2026-12-30T14:30").getTime());
  });

  it("clears the due date and link when they are blank, and never sends identity fields", () => {
    const body = toTaskBody({ ...EMPTY_TASK, title: "Quote" });
    expect(body.dueAt).toBeNull();
    expect(body.relatedTo).toBeNull();
    expect(body).not.toHaveProperty("createdBy");
    expect(body).not.toHaveProperty("workspaceId");
  });

  it("leaves the assignee out when the role cannot assign", () => {
    expect(toTaskBody({ ...EMPTY_TASK, title: "x", assignedTo: "u1" }, false)).not.toHaveProperty(
      "assignedTo",
    );
    expect(toTaskBody({ ...EMPTY_TASK, title: "x", assignedTo: "u1" }, true).assignedTo).toBe("u1");
  });

  it("round-trips a saved task into form fields", () => {
    const task: Task = {
      ...base,
      dueAt: "2026-12-30T00:00:00.000Z",
      hasDueTime: false,
      relatedTo: { kind: "deal", id: "d1" },
    };
    const fields = taskToFields(task);
    expect(fields.dueDate).toBe("2026-12-30");
    expect(fields.dueTime).toBe("");
    expect(fields.relatedKind).toBe("deal");
    expect(
      changedTaskFields(toTaskBody(fields), toTaskBody({ ...fields, priority: "high" })),
    ).toEqual({ priority: "high" });
  });

  it("treats a date-only task as due until the end of its date", () => {
    const task = { ...base, dueAt: "2026-12-20T00:00:00.000Z", hasDueTime: false };
    expect(dueMoment(task)).toBe(new Date("2026-12-21T00:00:00.000Z").getTime());
    expect(isOverdue(task, new Date("2026-12-20T18:00:00.000Z").getTime())).toBe(false);
    expect(isOverdue(task, new Date("2026-12-21T00:00:01.000Z").getTime())).toBe(true);
  });

  it("treats a timed task as overdue as soon as its time passes, and only while open", () => {
    const task = { ...base, dueAt: "2026-12-20T10:00:00.000Z", hasDueTime: true };
    expect(isOverdue(task, new Date("2026-12-20T10:00:01.000Z").getTime())).toBe(true);
    expect(
      isOverdue({ ...task, status: "completed" }, new Date("2026-12-21T00:00:00.000Z").getTime()),
    ).toBe(false);
  });

  it("groups tasks by due date", () => {
    const now = new Date("2026-12-21T12:00:00");
    expect(dueGroup(base, now)).toBe("none");
    expect(dueGroup({ ...base, dueAt: "2026-12-19T00:00:00.000Z" }, now)).toBe("overdue");
    expect(dueGroup({ ...base, dueAt: "2026-12-21T00:00:00.000Z" }, now)).toBe("today");
    expect(dueGroup({ ...base, dueAt: "2027-01-05T00:00:00.000Z" }, now)).toBe("upcoming");
  });

  it("sorts open tasks by due date with undated last, and closed tasks after open ones", () => {
    const sorted = sortTasks([
      { ...base, id: "none" },
      { ...base, id: "done", status: "completed", completedAt: "2026-12-20T00:00:00Z" },
      { ...base, id: "late", dueAt: "2026-12-25T00:00:00.000Z" },
      { ...base, id: "soon", dueAt: "2026-12-22T00:00:00.000Z" },
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["soon", "late", "none", "done"]);
  });
});

describe("Sprint 7 activity rules", () => {
  it("requires a summary", () => {
    expect(activityFieldsSchema.safeParse({ ...EMPTY_ACTIVITY, summary: " " }).success).toBe(false);
  });
  it("has no manual 'system' type", () => {
    expect(
      activityFieldsSchema.safeParse({ ...EMPTY_ACTIVITY, type: "system", summary: "x" }).success,
    ).toBe(false);
    expect(ACTIVITY_LABELS.system).toBe("System");
  });
  it("only follow-ups and meetings can be scheduled", () => {
    expect(canSchedule("follow_up")).toBe(true);
    expect(canSchedule("note")).toBe(false);
    const rel = { kind: "deal", id: "d1" } as const;
    const note = toActivityBody(
      { ...EMPTY_ACTIVITY, summary: "Hi", scheduledDate: "2026-12-30" },
      rel,
    );
    expect(note).not.toHaveProperty("scheduledAt");
    const followUp = toActivityBody(
      { ...EMPTY_ACTIVITY, type: "follow_up", summary: "Hi", scheduledDate: "2026-12-30" },
      rel,
    );
    expect(new Date(followUp.scheduledAt as string).getTime()).toBe(
      new Date("2026-12-30T09:00").getTime(),
    );
    expect(followUp.relatedTo).toEqual(rel);
  });
});

describe("Sprint 7 calendar rules", () => {
  it("shows six Monday-first weeks for a month and seven days for a week", () => {
    const month = visibleDays("month", parseDateKey("2026-12-21"));
    expect(month).toHaveLength(42);
    expect(month[0]!.getDay()).toBe(1);
    expect(visibleDays("week", parseDateKey("2026-12-21"))).toHaveLength(7);
  });
  it("keeps the query window within the API's 62-day limit", () => {
    const { from, to } = windowFor(visibleDays("month", parseDateKey("2026-12-21")));
    expect((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000).toBeLessThanOrEqual(
      62,
    );
  });
  it("moves by a month or a week", () => {
    expect(shift("month", parseDateKey("2026-12-21"), 1).getMonth()).toBe(0);
    expect(shift("week", parseDateKey("2026-12-21"), -1).getDate()).toBe(14);
  });
  it("places entries without a time on their saved date and lists all-day entries first", () => {
    const entry = (id: string, start: string, hasTime: boolean): CalendarEntry => ({
      id,
      source: "task",
      type: "task",
      title: id,
      status: "todo",
      priority: "normal",
      start,
      end: null,
      hasTime,
      assignedTo: null,
      relatedTo: null,
    });
    expect(entryDateKey(entry("a", "2026-12-30T00:00:00.000Z", false))).toBe("2026-12-30");
    const grouped = groupByDay([
      entry("timed", "2026-12-30T09:00:00", true),
      entry("allday", "2026-12-30T00:00:00.000Z", false),
    ]);
    expect(grouped.get("2026-12-30")!.map((e) => e.id)).toEqual(["allday", "timed"]);
  });
});

describe("Sprint 8 notification and dashboard rules", () => {
  it("opens the right page for each notification", () => {
    expect(notificationTarget({ type: "deal.won", entity: { kind: "deal", id: "d1" } })).toEqual({
      to: "/deals/$dealId",
      params: { dealId: "d1" },
    });
    expect(
      notificationTarget({ type: "task.overdue", entity: { kind: "task", id: "t1" } }),
    ).toEqual({ to: "/tasks", search: { task: "t1" } });
    expect(notificationTarget({ type: "invite.accepted", entity: {} })?.to).toBe("/team");
    expect(notificationTarget({ type: "x", entity: null })).toBeNull();
  });
  it("describes how long ago something happened", () => {
    const now = new Date("2026-12-21T12:00:00Z").getTime();
    expect(timeAgo("2026-12-21T11:59:40Z", now)).toBe("Just now");
    expect(timeAgo("2026-12-21T11:30:00Z", now)).toBe("30 min ago");
    expect(timeAgo("2026-12-21T09:00:00Z", now)).toBe("3 hr ago");
    expect(timeAgo("2026-12-19T12:00:00Z", now)).toBe("2 days ago");
  });
  it("never adds amounts in different currencies together", () => {
    const text = formatMoneyMap({ NGN: 1000, USD: 50 });
    expect(text).toContain("·");
    expect(formatMoneyMap({})).toBe("—");
    expect(formatMoneyMap({ NGN: 0 })).toBe("—");
  });
});
