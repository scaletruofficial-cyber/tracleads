import { z } from "zod";

import type { RelatedKind } from "@/lib/tasks";

/** In-app notifications, matching the Tracleads API (/notifications). */

export const NOTIFICATION_CATEGORIES = ["assignment", "task", "deal", "team"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_CATEGORY_INFO: Record<
  NotificationCategory,
  { label: string; hint: string }
> = {
  assignment: { label: "Assignments", hint: "A lead, deal or task is assigned to you." },
  task: {
    label: "Tasks",
    hint: "Reminders when your tasks are due soon or overdue, and status changes.",
  },
  deal: { label: "Deals", hint: "Deals you own move stage, or are won or lost." },
  team: { label: "Team", hint: "Teammates accept your invitations." },
};

export type NotificationEntity = { kind?: RelatedKind | "task" | "invite"; id?: string } | null;

export type AppNotification = {
  id: string;
  category: NotificationCategory;
  type: string;
  message: string;
  entity?: NotificationEntity;
  actorId?: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPrefs = Record<NotificationCategory, boolean>;
export const NOTIFICATIONS_PAGE_SIZE = 20;

export const notificationsSearchSchema = z.object({
  filter: z.enum(["all", "unread"]).optional().catch(undefined),
});

export type NotificationTarget = {
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
};

/** Where opening a notification goes. Null when it has no record to open. */
export function notificationTarget(
  n: Pick<AppNotification, "entity" | "type">,
): NotificationTarget | null {
  const kind = n.entity?.kind;
  const id = n.entity?.id;
  if (n.type === "invite.accepted") return { to: "/team" };
  if (!kind || !id) return null;
  switch (kind) {
    case "lead":
      return { to: "/leads/$leadId", params: { leadId: id } };
    case "contact":
      return { to: "/contacts/$contactId", params: { contactId: id } };
    case "company":
      return { to: "/companies/$companyId", params: { companyId: id } };
    case "deal":
      return { to: "/deals/$dealId", params: { dealId: id } };
    case "task":
      return { to: "/tasks", search: { task: id } };
    default:
      return null;
  }
}

export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
