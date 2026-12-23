import { z } from "zod";
import {
  CalendarClock,
  Mail,
  Phone,
  StickyNote,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import type { RelatedRef } from "@/lib/tasks";

/** Activity timeline, matching the Tracleads API (/activities). */

export const MANUAL_ACTIVITY_TYPES = ["note", "call", "meeting", "email", "follow_up"] as const;
export type ManualActivityType = (typeof MANUAL_ACTIVITY_TYPES)[number];
export type ActivityType = ManualActivityType | "system";

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  note: "Note",
  call: "Call",
  meeting: "Meeting",
  email: "Email",
  follow_up: "Follow-up",
  system: "System",
};
export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
  note: StickyNote,
  call: Phone,
  meeting: Users,
  email: Mail,
  follow_up: CalendarClock,
  system: Workflow,
};

export type Activity = {
  id: string;
  type: ActivityType;
  summary: string;
  body?: string | null;
  relatedTo: RelatedRef;
  actorId: string | null;
  occurredAt: string;
  scheduledAt?: string | null;
  event?: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
};

export const activityFieldsSchema = z.object({
  type: z.enum(MANUAL_ACTIVITY_TYPES),
  summary: z
    .string()
    .trim()
    .min(1, "Enter a short summary.")
    .max(200, "Summary must be 200 characters or fewer."),
  body: z.string().trim().max(5000, "Details must be 5000 characters or fewer."),
  scheduledDate: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date."),
  scheduledTime: z
    .string()
    .refine((v) => v === "" || /^\d{2}:\d{2}$/.test(v), "Enter a valid time."),
});
export type ActivityFields = z.infer<typeof activityFieldsSchema>;
export const EMPTY_ACTIVITY: ActivityFields = {
  type: "note",
  summary: "",
  body: "",
  scheduledDate: "",
  scheduledTime: "",
};

/** Only follow-ups and meetings can be scheduled; they then appear on the calendar. */
export const canSchedule = (type: ManualActivityType) => type === "follow_up" || type === "meeting";

export function toActivityBody(fields: ActivityFields, relatedTo: RelatedRef) {
  const schedule = canSchedule(fields.type) && fields.scheduledDate;
  return {
    type: fields.type,
    summary: fields.summary.trim(),
    ...(fields.body.trim() ? { body: fields.body.trim() } : {}),
    relatedTo,
    ...(schedule
      ? {
          scheduledAt: new Date(
            `${fields.scheduledDate}T${fields.scheduledTime || "09:00"}`,
          ).toISOString(),
        }
      : {}),
  };
}
