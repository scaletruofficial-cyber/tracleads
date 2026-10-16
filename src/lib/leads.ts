import { z } from "zod";

import type { StatusTone } from "@/components/app/status-indicator";

/** Stable backend values — must match the leads table check constraints. */
export const LEAD_STATUSES = ["new", "contacted", "qualified", "unqualified", "converted"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_SOURCES = ["website", "landing_page", "referral", "manual", "import", "unknown"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUS_INFO: Record<LeadStatus, { label: string; tone: StatusTone; hint: string }> = {
  new: { label: "New", tone: "info", hint: "Recently added and not yet qualified." },
  contacted: { label: "Contacted", tone: "warning", hint: "You've reached out or tried to." },
  qualified: { label: "Qualified", tone: "success", hint: "Relevant and worth pursuing." },
  unqualified: { label: "Unqualified", tone: "neutral", hint: "Not a fit." },
  converted: { label: "Converted", tone: "success", hint: "Progressed beyond the lead stage." },
};

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  website: "Website inquiry",
  landing_page: "Landing page",
  referral: "Referral",
  manual: "Manual entry",
  import: "Import / integration",
  unknown: "Unknown",
};

export const LEAD_SORTS = ["created_at", "updated_at", "name", "next_follow_up_at"] as const;
export type LeadSort = (typeof LEAD_SORTS)[number];
export const LEAD_SORT_LABEL: Record<LeadSort, string> = {
  created_at: "Date created",
  updated_at: "Last updated",
  name: "Name",
  next_follow_up_at: "Next follow-up",
};

export const LEADS_PAGE_SIZE = 25;

/** URL search params for the leads list. Invalid values fall back to defaults. */
export const leadsSearchSchema = z.object({
  q: z.string().max(100).optional().catch(undefined),
  status: z.enum(LEAD_STATUSES).optional().catch(undefined),
  source: z.enum(LEAD_SOURCES).optional().catch(undefined),
  assignee: z.string().max(40).optional().catch(undefined), // user uuid or "unassigned"
  sort: z.enum(LEAD_SORTS).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});
export type LeadsSearch = z.infer<typeof leadsSearchSchema>;

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).optional().or(z.literal(""));

/** Shared field rules for creating/editing a lead (client + server). */
export const leadFieldsSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the lead's name (at least 2 characters).").max(120, "Name must be 120 characters or fewer."),
    email: z.string().trim().max(254).email("Enter a valid email address.").optional().or(z.literal("")),
    phone: z
      .string()
      .trim()
      .max(40, "Phone must be 40 characters or fewer.")
      .regex(/^[+\d\s().-]*$/, "Use digits, spaces and + ( ) - only.")
      .optional()
      .or(z.literal("")),
    company_name: optionalText(160, "Company name"),
    inquiry: optionalText(2000, "Inquiry"),
    notes: optionalText(4000, "Notes"),
    status: z.enum(LEAD_STATUSES),
    source: z.enum(LEAD_SOURCES),
    source_detail: optionalText(200, "Source detail"),
    next_follow_up_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => Boolean(v.email || v.phone || v.inquiry), {
    message: "Add an email, a phone number or an inquiry so the team can follow up.",
    path: ["email"],
  });
export type LeadFields = z.infer<typeof leadFieldsSchema>;

export const followUpSchema = z.object({
  note: z.string().trim().min(1, "Write a short note.").max(1000, "Notes must be 1000 characters or fewer."),
  next_follow_up_at: z.string().datetime({ offset: true }).nullable().optional(),
});

export type LeadRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company_name: string | null;
  inquiry: string | null;
  notes: string | null;
  status: LeadStatus;
  source: LeadSource;
  source_detail: string | null;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadAssignee = { user_id: string; full_name: string; email: string; role: string; status: string };

export type FollowUp = {
  id: string;
  note: string;
  next_follow_up_at: string | null;
  created_by_name: string;
  created_at: string;
};

/** UI mirror of the database can_edit_lead rule. The database remains the authority. */
export function canEditLead(
  lead: Pick<LeadRow, "assigned_to" | "created_by">,
  userId: string,
  can: (p: string) => boolean,
): boolean {
  if (!can("leads.edit")) return false;
  return can("leads.assign") || lead.assigned_to === userId || lead.created_by === userId;
}

export function canFollowUpLead(
  lead: Pick<LeadRow, "assigned_to" | "created_by">,
  userId: string,
  can: (p: string) => boolean,
): boolean {
  if (!can("leads.followup")) return false;
  return !can("leads.edit") || canEditLead(lead, userId, can);
}

/** Escapes PostgREST `or()` filter metacharacters in user search text. */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()*%\\:"]/g, " ").replace(/\s+/g, " ").trim();
}

export function friendlyLeadError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? "");
  if (/permission/i.test(msg)) return "You don't have permission to do that.";
  if (/Assignee must be/i.test(msg)) return "That teammate can't be assigned. Pick an active member of this workspace.";
  if (/leads_contact_check/.test(msg)) return "Add an email, a phone number or an inquiry.";
  if (/not found/i.test(msg)) return "This lead no longer exists or you can't access it.";
  if (/Unauthorized/i.test(msg)) return "Your session has expired. Please sign in again.";
  return "Something went wrong. Please try again.";
}

export function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}
