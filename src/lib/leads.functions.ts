import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  followUpSchema,
  leadFieldsSchema,
  LEADS_PAGE_SIZE,
  leadsSearchSchema,
  sanitizeSearch,
  type FollowUp,
  type LeadAssignee,
  type LeadRow,
} from "@/lib/leads";

const LEAD_COLUMNS =
  "id, name, email, phone, company_name, inquiry, notes, status, source, source_detail, assigned_to, next_follow_up_at, created_by, updated_by, created_at, updated_at";

/** Generated RPC types mark every arg as string; nullable args are sent as SQL NULL. */
const nullable = (v: string | null | undefined) => (v ? v : null) as unknown as string;

function fail(message: string): never {
  throw new Error(message);
}

export const listLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    leadsSearchSchema.extend({ workspaceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = data.page ?? 1;
    const sort = data.sort ?? "created_at";
    const ascending = (data.dir ?? (sort === "name" || sort === "next_follow_up_at" ? "asc" : "desc")) === "asc";
    const from = (page - 1) * LEADS_PAGE_SIZE;

    let query = context.supabase
      .from("leads")
      .select(LEAD_COLUMNS, { count: "exact" })
      .eq("workspace_id", data.workspaceId);

    if (data.status) query = query.eq("status", data.status);
    if (data.source) query = query.eq("source", data.source);
    if (data.assignee === "unassigned") query = query.is("assigned_to", null);
    else if (data.assignee && z.string().uuid().safeParse(data.assignee).success)
      query = query.eq("assigned_to", data.assignee);
    const q = data.q ? sanitizeSearch(data.q) : "";
    if (q) query = query.or(`name.ilike.*${q}*,email.ilike.*${q}*,phone.ilike.*${q}*`);

    const { data: rows, count, error } = await query
      .order(sort, { ascending, nullsFirst: false })
      .order("id", { ascending: true })
      .range(from, from + LEADS_PAGE_SIZE - 1);
    if (error) fail(error.message);

    // Total in the workspace (unfiltered) lets the UI tell "empty" from "no results".
    const { count: total, error: totalError } = await context.supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", data.workspaceId);
    if (totalError) fail(totalError.message);

    return {
      rows: (rows ?? []) as LeadRow[],
      count: count ?? 0,
      workspaceTotal: total ?? 0,
      page,
      pageSize: LEADS_PAGE_SIZE,
    };
  });

export const listLeadAssignees = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("lead_assignees", {
      _workspace_id: data.workspaceId,
    });
    if (error) fail(error.message);
    return (rows ?? []) as LeadAssignee[];
  });

export const getLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ leadId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: lead, error } = await context.supabase
      .from("leads")
      .select(`${LEAD_COLUMNS}, workspace_id`)
      .eq("id", data.leadId)
      .maybeSingle();
    if (error) fail(error.message);
    if (!lead) return { lead: null, followUps: [] as FollowUp[] };

    const { data: followUps, error: fuError } = await context.supabase
      .from("lead_follow_ups")
      .select("id, note, next_follow_up_at, created_by_name, created_at")
      .eq("lead_id", data.leadId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (fuError) fail(fuError.message);

    return { lead: lead as LeadRow & { workspace_id: string }, followUps: (followUps ?? []) as FollowUp[] };
  });

const createInput = leadFieldsSchema.and(
  z.object({
    workspaceId: z.string().uuid(),
    assigned_to: z.string().uuid().nullable().optional(),
    follow_up_note: z.string().trim().max(1000).optional().or(z.literal("")),
  }),
);

export const createLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createInput.parse(input))
  .handler(async ({ data, context }) => {
    // Workspace membership and permissions are verified inside create_lead.
    const { data: id, error } = await context.supabase.rpc("create_lead", {
      _workspace_id: data.workspaceId,
      _name: data.name,
      _email: nullable(data.email),
      _phone: nullable(data.phone),
      _company_name: nullable(data.company_name),
      _inquiry: nullable(data.inquiry),
      _notes: nullable(data.notes),
      _status: data.status,
      _source: data.source,
      _source_detail: nullable(data.source_detail),
      _assigned_to: nullable(data.assigned_to),
      _next_follow_up_at: nullable(data.next_follow_up_at),
      _follow_up_note: nullable(data.follow_up_note),
    });
    if (error) fail(error.message);
    return { id: id as string };
  });

const updateInput = z.object({
  leadId: z.string().uuid(),
  changes: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    company_name: z.string(),
    inquiry: z.string(),
    notes: z.string(),
    status: z.string(),
    source: z.string(),
    source_detail: z.string(),
    next_follow_up_at: z.string().nullable(),
  }).partial(),
});

export const updateLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateInput.parse(input))
  .handler(async ({ data, context }) => {
    // Validate the merged record so a partial update can't leave an invalid lead.
    const { data: current, error: readError } = await context.supabase
      .from("leads")
      .select(LEAD_COLUMNS)
      .eq("id", data.leadId)
      .maybeSingle();
    if (readError) fail(readError.message);
    if (!current) fail("Lead not found");
    const merged = { ...current, ...data.changes };
    const parsed = leadFieldsSchema.safeParse({
      ...merged,
      email: merged.email ?? "",
      phone: merged.phone ?? "",
      company_name: merged.company_name ?? "",
      inquiry: merged.inquiry ?? "",
      notes: merged.notes ?? "",
      source_detail: merged.source_detail ?? "",
    });
    if (!parsed.success) fail(parsed.error.issues[0]?.message ?? "Invalid lead");

    const { error } = await context.supabase.rpc("update_lead", {
      _lead_id: data.leadId,
      _changes: data.changes,
    });
    if (error) fail(error.message);
    return { ok: true };
  });

export const assignLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ leadId: z.string().uuid(), assignedTo: z.string().uuid().nullable() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("assign_lead", {
      _lead_id: data.leadId,
      _assigned_to: nullable(data.assignedTo),
    });
    if (error) fail(error.message);
    return { ok: true };
  });

export const addLeadFollowUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    followUpSchema.extend({ leadId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("add_lead_follow_up", {
      _lead_id: data.leadId,
      _note: data.note,
      _next_follow_up_at: nullable(data.next_follow_up_at),
    });
    if (error) fail(error.message);
    return { ok: true };
  });
