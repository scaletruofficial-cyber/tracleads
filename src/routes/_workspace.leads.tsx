import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Plus, SearchX, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { SearchInput } from "@/components/app/search-input";
import { TableSkeleton } from "@/components/app/skeletons";
import { StatusIndicator } from "@/components/app/status-indicator";
import { EMPTY_LEAD_FORM, LeadForm, fromLocalInput, type LeadFormValues } from "@/components/leads/lead-form";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/workspace";
import {
  formatDate,
  friendlyLeadError,
  LEAD_SORT_LABEL,
  LEAD_SORTS,
  LEAD_SOURCE_LABEL,
  LEAD_SOURCES,
  LEAD_STATUS_INFO,
  LEAD_STATUSES,
  leadsSearchSchema,
  type LeadAssignee,
  type LeadSort,
} from "@/lib/leads";
import { createLead, listLeadAssignees, listLeads } from "@/lib/leads.functions";

const DESCRIPTION = "Track and follow up with potential customers.";

export const Route = createFileRoute("/_workspace/leads")({
  validateSearch: (search) => leadsSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Leads — Tracleads" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Leads — Tracleads" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeadsPage,
});

const ALL = "all";

function useAssignees(workspaceId: string, enabled: boolean) {
  const fetchAssignees = useServerFn(listLeadAssignees);
  return useQuery({
    queryKey: ["lead-assignees", workspaceId],
    queryFn: () => fetchAssignees({ data: { workspaceId } }),
    enabled,
    staleTime: 60_000,
  });
}

function LeadsPage() {
  const { workspace, can, permissionsLoading, loading } = useWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/leads" });
  const fetchLeads = useServerFn(listLeads);
  const ready = !loading && !permissionsLoading && workspace.id !== "empty-workspace" && can("leads.view");
  const [addOpen, setAddOpen] = useState(false);
  const [q, setQ] = useState(search.q ?? "");

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    const t = setTimeout(() => {
      const next = q.trim() || undefined;
      if (next !== search.q) void navigate({ search: (p) => ({ ...p, q: next, page: undefined }), replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const leadsQuery = useQuery({
    queryKey: ["leads", workspace.id, search],
    queryFn: () => fetchLeads({ data: { ...search, workspaceId: workspace.id } }),
    enabled: ready,
    placeholderData: keepPreviousData,
  });
  const assigneesQuery = useAssignees(workspace.id, ready);
  const assignees = assigneesQuery.data ?? [];
  const nameOf = (id: string | null) =>
    id ? (assignees.find((a) => a.user_id === id)?.full_name ?? "Former member") : "Unassigned";

  if (loading || permissionsLoading) return <div className="p-6"><TableSkeleton rows={6} columns={6} /></div>;
  if (!can("leads.view")) return <PermissionDenied />;

  const canCreate = can("leads.edit");
  const sort: LeadSort = search.sort ?? "created_at";
  const dir = search.dir ?? (sort === "name" || sort === "next_follow_up_at" ? "asc" : "desc");
  const update = (patch: Partial<typeof search>) =>
    void navigate({ search: (p) => ({ ...p, ...patch, page: undefined }) });
  const toggleSort = (key: LeadSort) =>
    update(sort === key ? { sort: key, dir: dir === "asc" ? "desc" : "asc" } : { sort: key, dir: undefined });

  const active = [
    search.q && { key: "q" as const, label: `Search: “${search.q}”` },
    search.status && { key: "status" as const, label: `Status: ${LEAD_STATUS_INFO[search.status].label}` },
    search.source && { key: "source" as const, label: `Source: ${LEAD_SOURCE_LABEL[search.source]}` },
    search.assignee && { key: "assignee" as const, label: `Assignee: ${search.assignee === "unassigned" ? "Unassigned" : nameOf(search.assignee)}` },
  ].filter(Boolean) as { key: "q" | "status" | "source" | "assignee"; label: string }[];

  const data = leadsQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.count / data.pageSize)) : 1;
  const page = search.page ?? 1;

  const addButton = canCreate ? (
    <Button onClick={() => setAddOpen(true)}>
      <Plus />
      Add lead
    </Button>
  ) : null;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Leads" description={DESCRIPTION} actions={addButton} />

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-soft">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_repeat(4,minmax(0,170px))]">
          <SearchInput
            aria-label="Search leads by name, email or phone"
            placeholder="Search name, email or phone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <FilterSelect
            label="Status"
            value={search.status}
            options={LEAD_STATUSES.map((s) => [s, LEAD_STATUS_INFO[s].label])}
            onChange={(v) => update({ status: v as typeof search.status })}
          />
          <FilterSelect
            label="Source"
            value={search.source}
            options={LEAD_SOURCES.map((s) => [s, LEAD_SOURCE_LABEL[s]])}
            onChange={(v) => update({ source: v as typeof search.source })}
          />
          <FilterSelect
            label="Assignee"
            value={search.assignee}
            options={[["unassigned", "Unassigned"], ...assignees.map((a) => [a.user_id, a.full_name] as [string, string])]}
            onChange={(v) => update({ assignee: v })}
          />
          <Select value={sort} onValueChange={(v) => update({ sort: v as LeadSort, dir: undefined })}>
            <SelectTrigger aria-label="Sort by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEAD_SORTS.map((s) => (
                <SelectItem key={s} value={s}>
                  Sort: {LEAD_SORT_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {active.length ? (
          <div className="flex flex-wrap items-center gap-2">
            {active.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => update({ [f.key]: undefined })}
                className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1 text-sm text-primary-deep hover:bg-primary-soft/70"
                aria-label={`Remove filter ${f.label}`}
              >
                {f.label}
                <X className="size-3.5" />
              </button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => void navigate({ search: {} })}>
              Reset filters
            </Button>
          </div>
        ) : null}
      </div>

      {leadsQuery.isError ? (
        <ErrorState title="We couldn't load your leads" description={friendlyLeadError(leadsQuery.error)} onRetry={() => void leadsQuery.refetch()} />
      ) : !data ? (
        <TableSkeleton rows={6} columns={6} />
      ) : data.workspaceTotal === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No leads yet"
          description={canCreate ? "Add your first lead to start tracking follow-ups." : "When your team adds leads, they'll appear here."}
          action={addButton}
        />
      ) : data.rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No leads match"
          description="Try a different search or clear your filters."
          action={<Button variant="secondary" onClick={() => void navigate({ search: {} })}>Reset filters</Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          {/* Desktop table */}
          <table className="hidden w-full text-left text-sm lg:table">
            <thead className="border-b border-border bg-muted/40 text-label text-muted-foreground">
              <tr>
                <SortTh label="Lead" k="name" sort={sort} dir={dir} onSort={toggleSort} />
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Assigned to</th>
                <SortTh label="Created" k="created_at" sort={sort} dir={dir} onSort={toggleSort} />
                <SortTh label="Next follow-up" k="next_follow_up_at" sort={sort} dir={dir} onSort={toggleSort} />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((lead) => (
                <tr key={lead.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="max-w-[220px] px-4 py-3">
                    <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block truncate font-medium text-foreground hover:text-primary-deep" title={lead.name}>
                      {lead.name}
                    </Link>
                    {lead.company_name ? <span className="block truncate text-muted-foreground">{lead.company_name}</span> : null}
                  </td>
                  <td className="max-w-[220px] px-4 py-3 text-muted-foreground">
                    <span className="block truncate" title={lead.email ?? ""}>{lead.email ?? "—"}</span>
                    {lead.phone ? <span className="block truncate">{lead.phone}</span> : null}
                  </td>
                  <td className="px-4 py-3">
                    <StatusIndicator tone={LEAD_STATUS_INFO[lead.status].tone} label={LEAD_STATUS_INFO[lead.status].label} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{LEAD_SOURCE_LABEL[lead.source]}</td>
                  <td className="px-4 py-3 text-muted-foreground">{nameOf(lead.assigned_to)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(lead.created_at)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(lead.next_follow_up_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile / tablet cards */}
          <ul className="divide-y divide-border lg:hidden">
            {data.rows.map((lead) => (
              <li key={lead.id}>
                <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block space-y-1.5 p-4 hover:bg-muted/30">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-foreground">{lead.name}</span>
                    <StatusIndicator tone={LEAD_STATUS_INFO[lead.status].tone} label={LEAD_STATUS_INFO[lead.status].label} />
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{lead.email ?? lead.phone ?? lead.inquiry}</p>
                  <p className="text-sm text-muted-foreground">
                    {LEAD_SOURCE_LABEL[lead.source]} · {nameOf(lead.assigned_to)}
                    {lead.next_follow_up_at ? ` · Follow up ${formatDate(lead.next_follow_up_at)}` : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted-foreground">
            <span>
              {data.count} lead{data.count === 1 ? "" : "s"} · Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => void navigate({ search: (p) => ({ ...p, page: page - 1 > 1 ? page - 1 : undefined }) })}>
                <ChevronLeft />
                Previous
              </Button>
              <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => void navigate({ search: (p) => ({ ...p, page: page + 1 }) })}>
                Next
                <ChevronRight />
              </Button>
            </div>
          </div>
        </div>
      )}

      {canCreate ? (
        <AddLeadSheet open={addOpen} onOpenChange={setAddOpen} workspaceId={workspace.id} canAssign={can("leads.assign")} assignees={assignees} />
      ) : null}
    </div>
  );
}

function SortTh({ label, k, sort, dir, onSort }: { label: string; k: LeadSort; sort: LeadSort; dir: string; onSort: (k: LeadSort) => void }) {
  const isActive = sort === k;
  return (
    <th className="px-4 py-3 font-medium" aria-sort={isActive ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1 hover:text-foreground">
        {label}
        {isActive ? dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : null}
      </button>
    </th>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string | undefined; options: [string, string][]; onChange: (v: string | undefined) => void }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger aria-label={`Filter by ${label.toLowerCase()}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All {label === "Status" ? "statuses" : label === "Source" ? "sources" : "assignees"}</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AddLeadSheet({
  open,
  onOpenChange,
  workspaceId,
  canAssign,
  assignees,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  workspaceId: string;
  canAssign: boolean;
  assignees: LeadAssignee[];
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useServerFn(createLead);
  const mutation = useMutation({
    mutationFn: (v: LeadFormValues) =>
      create({
        data: {
          workspaceId,
          name: v.name,
          email: v.email,
          phone: v.phone,
          company_name: v.company_name,
          inquiry: v.inquiry,
          notes: v.notes,
          status: v.status,
          source: v.source,
          source_detail: v.source_detail,
          next_follow_up_at: fromLocalInput(v.next_follow_up_at),
          assigned_to: canAssign && v.assigned_to ? v.assigned_to : null,
          follow_up_note: v.follow_up_note,
        },
      }),
    onSuccess: async ({ id }) => {
      await queryClient.invalidateQueries({ queryKey: ["leads", workspaceId] });
      toast.success("Lead added");
      onOpenChange(false);
      void navigate({ to: "/leads/$leadId", params: { leadId: id } });
    },
    onError: (err) => toast.error(friendlyLeadError(err)),
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6">
          <SheetTitle>Add lead</SheetTitle>
          <SheetDescription>Fields marked * are required. Add at least one way to follow up.</SheetDescription>
        </SheetHeader>
        {open ? (
          <LeadForm
            initial={EMPTY_LEAD_FORM}
            mode="create"
            canAssign={canAssign}
            assignees={assignees}
            submitting={mutation.isPending}
            submitLabel="Add lead"
            onSubmit={(v) => mutation.mutate(v)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
