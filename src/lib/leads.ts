import { z } from "zod";

import type { StatusTone } from "@/components/app/status-indicator";

/** Values accepted by the Tracleads API for lead status. */
export const LEAD_STATUSES = ["new", "contacted", "qualified", "unqualified", "converted"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Suggested sources; the API stores source as free text. */
export const LEAD_SOURCES = ["manual", "website", "referral", "shopify", "other"] as const;

export const LEAD_STATUS_INFO: Record<LeadStatus, { label: string; tone: StatusTone; hint: string }> = {
  new: { label: "New", tone: "info", hint: "Recently added and not yet qualified." },
  contacted: { label: "Contacted", tone: "warning", hint: "You've reached out or tried to." },
  qualified: { label: "Qualified", tone: "success", hint: "Relevant and worth pursuing." },
  unqualified: { label: "Unqualified", tone: "neutral", hint: "Not a fit." },
  converted: { label: "Converted", tone: "success", hint: "Turned into a contact or deal." },
};

const SOURCE_LABEL: Record<string, string> = {
  manual: "Manual entry",
  website: "Website",
  referral: "Referral",
  shopify: "Shopify",
  other: "Other",
};
export function sourceLabel(source: string | null | undefined): string {
  if (!source) return "—";
  return SOURCE_LABEL[source] ?? source;
}

/** Sort keys the UI offers; `-` prefix means descending in the API. */
export const LEAD_SORTS = ["createdAt", "name", "value"] as const;
export type LeadSort = (typeof LEAD_SORTS)[number];
export const LEAD_SORT_LABEL: Record<LeadSort, string> = { createdAt: "Date created", name: "Name", value: "Value" };

export const LEADS_PAGE_SIZE = 25;

export const leadsSearchSchema = z.object({
  q: z.string().max(100).optional().catch(undefined),
  status: z.enum(LEAD_STATUSES).optional().catch(undefined),
  source: z.string().max(40).optional().catch(undefined),
  assignee: z.string().max(60).optional().catch(undefined), // user id or "me"
  sort: z.enum(LEAD_SORTS).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});
export type LeadsSearch = z.infer<typeof leadsSearchSchema>;

/** Builds the API `sort` value: name sorts A→Z by default, others newest/highest first. */
export function apiSort(sort: LeadSort = "createdAt", dir?: "asc" | "desc"): string {
  const d = dir ?? (sort === "name" ? "asc" : "desc");
  return d === "desc" ? `-${sort}` : sort;
}

export const leadFieldsSchema = z.object({
  name: z.string().trim().min(1, "Enter the lead's name.").max(120, "Name must be 120 characters or fewer."),
  email: z.string().trim().max(254).email("Enter a valid email address.").optional().or(z.literal("")),
  phone: z.string().trim().max(40, "Phone must be 40 characters or fewer.").optional().or(z.literal("")),
  company: z.string().trim().max(160).optional().or(z.literal("")),
  source: z.string().trim().max(40).optional().or(z.literal("")),
  status: z.enum(LEAD_STATUSES),
  value: z.string().trim().regex(/^\d*(\.\d+)?$/, "Enter a number, e.g. 250000.").optional().or(z.literal("")),
  notes: z.string().trim().max(4000, "Notes must be 4000 characters or fewer.").optional().or(z.literal("")),
});
export type LeadFields = z.infer<typeof leadFieldsSchema>;

export type Lead = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  source: string | null;
  status: LeadStatus;
  value: number | null;
  notes: string | null;
  assignedTo: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  emailVerified?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
};

/** Converts form fields into an API body; blank text becomes null. */
export function toLeadBody(v: LeadFields) {
  const t = (s: string | undefined) => (s && s.trim() ? s.trim() : null);
  return {
    name: v.name.trim(),
    email: t(v.email),
    phone: t(v.phone),
    company: t(v.company),
    source: t(v.source),
    status: v.status,
    value: v.value ? Number(v.value) : null,
    notes: t(v.notes),
  };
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

export function formatMoney(value: number | null | undefined, currency = "NGN"): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}
