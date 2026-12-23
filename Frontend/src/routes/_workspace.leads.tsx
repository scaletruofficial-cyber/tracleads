import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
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
import { EMPTY_LEAD_FORM, LeadForm, type LeadFormValues } from "@/components/leads/lead-form";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/workspace";
import { api, apiList, errorMessage, fieldErrors } from "@/lib/api";
import {
  apiSort,
  formatDate,
  formatMoney,
  LEAD_SORT_LABEL,
  LEAD_SORTS,
  LEAD_SOURCES,
  LEAD_STATUS_INFO,
  LEAD_STATUSES,
  LEADS_PAGE_SIZE,
  leadsSearchSchema,
  sourceLabel,
  toLeadBody,
  type Lead,
  type LeadSort,
  type TeamMember,
} from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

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

function LeadsPage() {
  const { user, can, loading } = useWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/leads" });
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

  const page = search.page ?? 1;
  const leadsQuery = useQuery({
    queryKey: ["leads", search],
    queryFn: () =>
      apiList<Lead>("/leads", {
        page,
        limit: LEADS_PAGE_SIZE,
        sort: apiSort(search.sort, search.dir),
        q: search.q,
        status: search.status,
        source: search.source,
        assignedTo: search.assignee,
      }),
    enabled: !loading && can("leads.view"),
    placeholderData: keepPreviousData,
  });
  const teamQuery = useTeamMembers(!loading && can("team.view"));
  const members = teamQuery.data ?? [];
  const nameOf = (id: string | null) => memberName(members, id, user.id);

  if (loading) return <div className="p-6"><TableSkeleton rows={6} columns={6} /></div>;
  if (!can("leads.view")) return <PermissionDenied />;

  const canCreate = can("leads.edit");
  const sort: LeadSort = search.sort ?? "createdAt";
  const dir = search.dir ?? (sort === "name" ? "asc" : "desc");
  const update = (patch: Partial<typeof search>) => void navigate({ search: (p) => ({ ...p, ...patch, page: undefined }) });
  const toggleSort = (key: LeadSort) =>
    update(sort === key ? { sort: key, dir: dir === "asc" ? "desc" : "asc" } : { sort: key, dir: undefined });
  const filtered = Boolean(search.q || search.status || search.source || search.assignee);

  const active = [
    search.q && { key: "q" as const, label: `Search: “${search.q}”` },
    search.status && { key: "status" as const, label: `Status: ${LEAD_STATUS_INFO[search.status].label}` },
    search.source && { key: "source" as const, label: `Source: ${sourceLabel(search.source)}` },
    search.assignee && { key: "assignee" as const, label: `Assignee: ${search.assignee === "me" ? "Me" : nameOf(search.assignee)}` },
  ].filter(Boolean) as { key: "q" | "status" | "source" | "assignee"; label: string }[];

  const data = leadsQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.meta.total / (data.meta.limit || LEADS_PAGE_SIZE))) : 1;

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
          <SearchInput aria-label="Search leads" placeholder="Search name, email, phone or company" value={q} onChange={(e) => setQ(e.target.value)} />
          <FilterSelect label="Status" allLabel="All statuses" value={search.status} options={LEAD_STATUSES.map((s) => [s, LEAD_STATUS_INFO[s].label])} onChange={(v) => update({ status: v as typeof search.status })} />
          <FilterSelect label="Source" allLabel="All sources" value={search.source} options={LEAD_SOURCES.map((s) => [s, sourceLabel(s)])} onChange={(v) => update({ source: v })} />
          <FilterSelect
            label="Assignee"
            allLabel="Everyone"
            value={search.assignee}
            options={[["me", "My leads"], ...members.filter((m) => m.id !== user.id).map((m) => [m.id, m.name] as [string, string])]}
            onChange={(v) => update({ assignee: v })}
          />
          <Select value={sort} onValueChange={(v) => update({ sort: v as LeadSort, dir: undefined })}>
            <SelectTrigger aria-label="Sort by"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_SORTS.map((s) => <SelectItem key={s} value={s}>Sort: {LEAD_SORT_LABEL[s]}</SelectItem>)}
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
            <Button variant="ghost" size="sm" onClick={() => void navigate({ search: {} })}>Reset filters</Button>
          </div>
        ) : null}
      </div>

      {leadsQuery.isError ? (
        <ErrorState title="We couldn't load your leads" description={errorMessage(leadsQuery.error)} onRetry={() => void leadsQuery.refetch()} />
      ) : !data ? (
        <TableSkeleton rows={6} columns={6} />
      ) : data.data.length === 0 && !filtered ? (
        <EmptyState
          icon={UserPlus}
          title="No leads yet"
          description={canCreate ? "Add your first lead to start tracking follow-ups." : "When your team adds leads, they'll appear here."}
          action={addButton}
        />
      ) : data.data.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No leads match"
          description="Try a different search or clear your filters."
          action={<Button variant="secondary" onClick={() => void navigate({ search: {} })}>Reset filters</Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <table className="hidden w-full text-left text-sm lg:table">
            <thead className="border-b border-border bg-muted/40 text-label text-muted-foreground">
              <tr>
                <SortTh label="Lead" k="name" sort={sort} dir={dir} onSort={toggleSort} />
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <SortTh label="Value" k="value" sort={sort} dir={dir} onSort={toggleSort} />
                <th className="px-4 py-3 font-medium">Assigned to</th>
                <SortTh label="Created" k="createdAt" sort={sort} dir={dir} onSort={toggleSort} />
              </tr>
            </thead>
            <tbody>
              {data.data.map((lead) => (
                <tr key={lead.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="max-w-[220px] px-4 py-3">
                    <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block truncate font-medium text-foreground hover:text-primary-deep" title={lead.name}>
                      {lead.name}
                    </Link>
                    {lead.company ? <span className="block truncate text-muted-foreground">{lead.company}</span> : null}
                  </td>
                  <td className="max-w-[220px] px-4 py-3 text-muted-foreground">
                    <span className="block truncate">{lead.email ?? "—"}</span>
                    {lead.phone ? <span className="block truncate">{lead.phone}</span> : null}
                  </td>
                  <td className="px-4 py-3"><StatusIndicator tone={LEAD_STATUS_INFO[lead.status]?.tone ?? "neutral"} label={LEAD_STATUS_INFO[lead.status]?.label ?? lead.status} /></td>
                  <td className="px-4 py-3 text-muted-foreground">{sourceLabel(lead.source)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatMoney(lead.value)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{nameOf(lead.assignedTo)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(lead.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="divide-y divide-border lg:hidden">
            {data.data.map((lead) => (
              <li key={lead.id}>
                <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block space-y-1.5 p-4 hover:bg-muted/30">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-foreground">{lead.name}</span>
                    <StatusIndicator tone={LEAD_STATUS_INFO[lead.status]?.tone ?? "neutral"} label={LEAD_STATUS_INFO[lead.status]?.label ?? lead.status} />
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{lead.email ?? lead.phone ?? lead.company ?? "—"}</p>
                  <p className="text-sm text-muted-foreground">
                    {sourceLabel(lead.source)} · {nameOf(lead.assignedTo)}
                    {lead.value !== null ? ` · ${formatMoney(lead.value)}` : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted-foreground">
            <span>{data.meta.total} lead{data.meta.total === 1 ? "" : "s"} · Page {page} of {totalPages}</span>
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

      {canCreate ? <AddLeadSheet open={addOpen} onOpenChange={setAddOpen} assignees={members} /> : null}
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

function FilterSelect({ label, allLabel, value, options, onChange }: { label: string; allLabel: string; value: string | undefined; options: [string, string][]; onChange: (v: string | undefined) => void }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger aria-label={`Filter by ${label.toLowerCase()}`}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function AddLeadSheet({ open, onOpenChange, assignees }: { open: boolean; onOpenChange: (o: boolean) => void; assignees: TeamMember[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: (v: LeadFormValues) =>
      api<Lead>("/leads", { method: "POST", body: { ...toLeadBody(v), ...(v.assignedTo ? { assignedTo: v.assignedTo } : {}) } }),
    onSuccess: async (lead) => {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Lead added");
      onOpenChange(false);
      void navigate({ to: "/leads/$leadId", params: { leadId: lead.id } });
    },
    onError: (err) => {
      setServerErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    },
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6">
          <SheetTitle>Add lead</SheetTitle>
          <SheetDescription>Fields marked * are required. New leads are assigned to you unless you pick someone else.</SheetDescription>
        </SheetHeader>
        {open ? (
          <LeadForm
            initial={EMPTY_LEAD_FORM}
            mode="create"
            assignees={assignees}
            submitting={mutation.isPending}
            submitLabel="Add lead"
            serverErrors={serverErrors}
            onSubmit={(v) => mutation.mutate(v)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
