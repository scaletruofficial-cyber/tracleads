import { z } from "zod";
import { apiList, ApiError } from "@/lib/api";

/** Contacts & companies: types and rules matching the Tracleads API (/contacts, /companies). */

export const CRM_PAGE_SIZE = 25;

export type Contact = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  title: string | null;
  notes: string | null;
  companyId: string | null;
  assignedTo: string | null;
  source?: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type Company = {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  phone: string | null;
  notes: string | null;
  assignedTo: string | null;
  /** Present only if the API returns it; never invented on the client. */
  contactCount?: number;
  createdAt: string;
  updatedAt?: string;
};

const text = (max: number, msg: string) => z.string().trim().max(max, msg).optional().or(z.literal(""));

export const contactFieldsSchema = z.object({
  name: z.string().trim().min(1, "Enter the contact's name.").max(120, "Name must be 120 characters or fewer."),
  email: z.string().trim().max(254).email("Enter a valid email address.").optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(40, "Phone must be 40 characters or fewer.")
    .regex(/^[+()\d\s.-]*$/, "Use digits, spaces and + ( ) - only.")
    .optional()
    .or(z.literal("")),
  title: text(120, "Job title must be 120 characters or fewer."),
  companyId: z.string().optional().or(z.literal("")),
  assignedTo: z.string().optional(),
  notes: text(4000, "Notes must be 4000 characters or fewer."),
});
export type ContactFields = z.infer<typeof contactFieldsSchema>;

/** Accepts "acme.com" or a full http(s) address. */
export const websiteSchema = z
  .string()
  .trim()
  .max(255)
  .refine((v) => v === "" || /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(v), "Enter a valid website, e.g. acme.com.");

export const companyFieldsSchema = z.object({
  name: z.string().trim().min(1, "Enter the company name.").max(160, "Name must be 160 characters or fewer."),
  website: websiteSchema.optional().or(z.literal("")),
  industry: text(80, "Industry must be 80 characters or fewer."),
  assignedTo: z.string().optional(),
  phone: contactFieldsSchema.shape.phone,
  notes: text(4000, "Notes must be 4000 characters or fewer."),
});
export type CompanyFields = z.infer<typeof companyFieldsSchema>;

const blank = (s: string | undefined) => (s && s.trim() ? s.trim() : null);

export function normalizeWebsite(v: string | undefined): string | null {
  const s = blank(v);
  if (!s) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || !url.hostname.includes(".")) return null;
    return url.href;
  } catch { return null; }
}

export function toContactBody(v: ContactFields) {
  return {
    name: v.name.trim(),
    ...(v.assignedTo !== undefined ? { assignedTo: blank(v.assignedTo) } : {}),
    email: blank(v.email)?.toLowerCase() ?? null,
    phone: blank(v.phone),
    title: blank(v.title),
    companyId: blank(v.companyId),
    notes: blank(v.notes),
  };
}

export function toCompanyBody(v: CompanyFields) {
  return {
    name: v.name.trim(),
    ...(v.assignedTo !== undefined ? { assignedTo: blank(v.assignedTo) } : {}),
    website: normalizeWebsite(v.website),
    industry: blank(v.industry),
    phone: blank(v.phone),
    notes: blank(v.notes),
  };
}

/** Only the fields that changed, so edits never overwrite unrelated values. */
export function changedFields<T extends Record<string, unknown>>(prev: T, next: T): Partial<T> {
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => prev[k] !== v)) as Partial<T>;
}

/** Likely duplicates in the same workspace: same email, or same name and phone. */
export function findDuplicates(candidate: { name: string; email: string | null; phone: string | null }, existing: Contact[], selfId?: string): Contact[] {
  const email = candidate.email?.toLowerCase();
  const digits = (s: string | null) => (s ?? "").replace(/\D/g, "");
  const phone = digits(candidate.phone);
  const name = candidate.name.trim().toLowerCase();
  return existing.filter((c) => {
    if (c.id === selfId) return false;
    if (email && c.email?.toLowerCase() === email) return true;
    return phone.length >= 7 && digits(c.phone) === phone && c.name.trim().toLowerCase() === name;
  });
}

export const CRM_SORTS = ["createdAt", "name"] as const;
export type CrmSort = (typeof CRM_SORTS)[number];
export const CRM_SORT_LABEL: Record<CrmSort, string> = { createdAt: "Date created", name: "Name" };

export function crmApiSort(sort: CrmSort = "createdAt", dir?: "asc" | "desc"): string {
  const d = dir ?? (sort === "name" ? "asc" : "desc");
  return d === "desc" ? `-${sort}` : sort;
}

const base = {
  q: z.string().max(100).optional().catch(undefined),
  assignee: z.string().max(60).optional().catch(undefined),
  sort: z.enum(CRM_SORTS).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
};
export const contactsSearchSchema = z.object({ ...base, company: z.string().max(60).optional().catch(undefined) });
export type ContactsSearch = z.infer<typeof contactsSearchSchema>;
export const companiesSearchSchema = z.object(base);
export type CompaniesSearch = z.infer<typeof companiesSearchSchema>;

export function websiteHost(url: string | null): string {
  if (!url) return "—";
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** Retrieves every selector page; no records beyond page one are silently omitted. */
export async function allCompanyOptions(): Promise<Company[]> {
  const companies: Company[] = [];
  let page = 1;
  while (true) {
    const result = await apiList<Company>("/companies", { page, limit: 100, sort: "name" });
    companies.push(...result.data);
    if (companies.length >= result.meta.total || !result.data.length) return companies;
    page += 1;
  }
}

/** UI preflight only: the external backend must enforce this atomically as well. */
export function assertCompanyRemovable(contactCount: number | undefined): void {
  if (contactCount === undefined || contactCount > 0) {
    throw new ApiError(409, "COMPANY_HAS_CONTACTS", "Unlink or move this company's contacts before deleting it.");
  }
}
