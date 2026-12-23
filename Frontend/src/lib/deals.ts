import { z } from "zod";
import { apiList } from "@/lib/api";

export const DEAL_STAGES = ["new", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
export const DEAL_PAGE_SIZE = 25;

export const OPEN_DEAL_STAGES = ["new", "qualified", "proposal", "negotiation"] as const satisfies readonly DealStage[];
export const CLOSED_DEAL_STAGES = ["won", "lost"] as const satisfies readonly DealStage[];

export const DEAL_STAGE_LABELS: Record<DealStage, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export type Deal = {
  id: string;
  title: string;
  value: number;
  currency: string;
  stage: DealStage;
  expectedCloseDate: string | null;
  notes: string | null;
  contactId: string | null;
  companyId: string | null;
  assignedTo: string | null;
  closedAt: string | null;
  createdBy?: string;
  updatedBy?: string;
  closedBy?: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type DealFields = {
  title: string;
  value: string;
  currency: string;
  stage: DealStage;
  expectedCloseDate: string;
  notes: string;
  contactId: string;
  companyId: string;
  assignedTo: string;
};

const validDateOnly = (value: string) => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const dealFieldsSchema = z.object({
  title: z.string().trim().min(1, "Enter a deal name.").max(160, "Deal name must be 160 characters or fewer."),
  value: z
    .string()
    .trim()
    .min(1, "Enter a deal value.")
    .refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0, "Enter a non-negative amount."),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/, "Use a 3-letter currency code, such as NGN."),
  stage: z.enum(DEAL_STAGES),
  expectedCloseDate: z.string().refine(validDateOnly, "Enter a valid close date."),
  notes: z.string().trim().max(4000, "Notes must be 4000 characters or fewer."),
  contactId: z.string(),
  companyId: z.string(),
  assignedTo: z.string(),
});

export const EMPTY_DEAL: DealFields = {
  title: "",
  value: "",
  currency: "NGN",
  stage: "new",
  expectedCloseDate: "",
  notes: "",
  contactId: "",
  companyId: "",
  assignedTo: "",
};

export function dealToFields(deal: Deal): DealFields {
  return {
    title: deal.title,
    value: String(deal.value),
    currency: deal.currency || "NGN",
    stage: deal.stage,
    expectedCloseDate: deal.expectedCloseDate?.slice(0, 10) ?? "",
    notes: deal.notes ?? "",
    contactId: deal.contactId ?? "",
    companyId: deal.companyId ?? "",
    assignedTo: deal.assignedTo ?? "",
  };
}

const blankToNull = (value: string) => (value.trim() ? value.trim() : null);

/** Values are the only required amount field; relationships and notes remain optional. */
export function toDealBody(fields: DealFields, canAssign = true) {
  return {
    title: fields.title.trim(),
    value: Number(fields.value),
    currency: fields.currency.trim().toUpperCase(),
    stage: fields.stage,
    expectedCloseDate: fields.expectedCloseDate
      ? new Date(`${fields.expectedCloseDate}T00:00:00.000Z`).toISOString()
      : null,
    notes: blankToNull(fields.notes),
    contactId: blankToNull(fields.contactId),
    companyId: blankToNull(fields.companyId),
    ...(canAssign ? { assignedTo: blankToNull(fields.assignedTo) } : {}),
  };
}

export function changedDealFields<T extends Record<string, unknown>>(before: T, after: T): Partial<T> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => before[key] !== value)) as Partial<T>;
}

export const DEAL_SORTS = ["value", "expectedCloseDate"] as const;
export type DealSort = (typeof DEAL_SORTS)[number];
export const DEAL_SORT_LABELS: Record<DealSort, string> = {
  value: "Value",
  expectedCloseDate: "Expected close date",
};

export function dealApiSort(sort: DealSort = "expectedCloseDate", dir: "asc" | "desc" = "desc"): string {
  return dir === "desc" ? `-${sort}` : sort;
}

const stageSchema = z.enum(DEAL_STAGES);
export const dealsSearchSchema = z.object({
  q: z.string().max(100).optional().catch(undefined),
  stage: stageSchema.optional().catch(undefined),
  assignee: z.string().max(60).optional().catch(undefined),
  company: z.string().max(60).optional().catch(undefined),
  sort: z.enum(DEAL_SORTS).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});
export type DealsSearch = z.infer<typeof dealsSearchSchema>;

export type DealFilters = Pick<DealsSearch, "q" | "stage" | "assignee" | "company">;

/** Loads all authorized pages for a pipeline stage; the API caps each response at 100. */
export async function allDeals(filters: DealFilters = {}): Promise<Deal[]> {
  const records: Deal[] = [];
  let page = 1;

  while (true) {
    const result = await apiList<Deal>("/deals", {
      page,
      limit: 100,
      q: filters.q,
      stage: filters.stage,
      assignedTo: filters.assignee,
      companyId: filters.company,
      sort: "-createdAt",
    });
    records.push(...result.data);
    if (records.length >= result.meta.total || result.data.length === 0) return records;
    page += 1;
  }
}

export function formatDealValue(value: number, currency = "NGN"): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${new Intl.NumberFormat().format(value)}`;
  }
}

/** Keeps pipeline totals separate by currency; no conversion rate is invented. */
export function dealTotalsByCurrency(deals: Pick<Deal, "value" | "currency">[]): Record<string, number> {
  return deals.reduce<Record<string, number>>((totals, deal) => {
    const currency = deal.currency || "NGN";
    totals[currency] = (totals[currency] ?? 0) + deal.value;
    return totals;
  }, {});
}