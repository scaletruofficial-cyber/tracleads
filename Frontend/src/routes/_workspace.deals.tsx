import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarDays, Handshake, LayoutGrid, List, Plus, SearchX, UserRound } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { SearchInput } from "@/components/app/search-input";
import { TableSkeleton } from "@/components/app/skeletons";
import { ActiveFilters, FilterSelect, Pager, SortTh, useDebouncedQ } from "@/components/crm/list-kit";
import { DealForm } from "@/components/deals/deal-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/workspace";
import { api, apiList, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import { DEAL_PAGE_SIZE, DEAL_STAGE_LABELS, DEAL_STAGES, OPEN_DEAL_STAGES, CLOSED_DEAL_STAGES, allDeals, dealApiSort, dealTotalsByCurrency, dealsSearchSchema, formatDealValue, toDealBody, type Deal, type DealFields, type DealSort, type DealStage } from "@/lib/deals";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";
import { useCompanyOptions } from "@/components/crm/crm-forms";
import { useDealContactOptions } from "@/components/deals/deal-forms";

const DESCRIPTION = "Track sales opportunities from qualification through close.";
type ViewMode = "pipeline" | "list";
type ReopenRequest = { deal: Deal; stage: DealStage } | null;

export const Route = createFileRoute("/_workspace/deals")({
  validateSearch: (search) => dealsSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Deals & Pipeline — Tracleads" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Deals & Pipeline — Tracleads" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DealsPage,
});

function DealsPage() {
  const { user, can, loading } = useWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/deals" });
  const queryClient = useQueryClient();
  const [view, setView] = useState<ViewMode>("pipeline");
  const [addOpen, setAddOpen] = useState(false);
  const [reopenRequest, setReopenRequest] = useState<ReopenRequest>(null);
  const commitQ = useCallback((q: string | undefined) => void navigate({ search: (previous) => ({ ...previous, q, page: undefined }), replace: true }), [navigate]);
  const [q, setQ] = useDebouncedQ(search.q, commitQ);
  const allowed = !loading && can("deals.view");
  const canEdit = can("deals.edit");
  const canAssign = can("team.view");
  const page = search.page ?? 1;
  const sort: DealSort = search.sort ?? "expectedCloseDate";
  const dir = search.dir ?? "desc";
  const hasFilters = Boolean(search.q || search.stage || search.assignee || search.company);
  const update = (patch: Partial<typeof search>) => void navigate({ search: (previous) => ({ ...previous, ...patch, page: undefined }) });
  const toggleSort = (key: DealSort) => update(sort === key ? { sort: key, dir: dir === "asc" ? "desc" : "asc" } : { sort: key, dir: undefined });

  const filters = { q: search.q, stage: search.stage, assignee: search.assignee, company: search.company };
  const listQuery = useQuery({
    queryKey: ["deals", "list", search],
    queryFn: () => apiList<Deal>("/deals", {
      page,
      limit: DEAL_PAGE_SIZE,
      sort: dealApiSort(sort, dir),
      q: search.q,
      stage: search.stage,
      assignedTo: search.assignee,
      companyId: search.company,
    }),
    enabled: allowed && view === "list",
    placeholderData: keepPreviousData,
  });
  const pipelineQuery = useQuery({
    queryKey: ["deals", "pipeline", filters],
    queryFn: async () => {
      const stages = search.stage ? [search.stage] : DEAL_STAGES;
      const buckets = await Promise.all(stages.map(async (stage) => [stage, await allDeals({ ...filters, stage })] as const));
      return Object.fromEntries(buckets) as Partial<Record<DealStage, Deal[]>>;
    },
    enabled: allowed && view === "pipeline",
  });
  const workspaceCount = useQuery({
    queryKey: ["deals", "workspace-count"],
    queryFn: () => apiList<Deal>("/deals", { limit: 1 }),
    enabled: allowed && hasFilters,
    staleTime: 30_000,
  });
  const contacts = useDealContactOptions(allowed);
  const companies = useCompanyOptions(allowed);
  const team = useTeamMembers(allowed && canAssign);
  const mutation = useMutation({
    mutationFn: ({ dealId, stage }: { dealId: string; stage: DealStage }) => api<Deal>(`/deals/${dealId}`, { method: "PATCH", body: { stage } }),
    onSuccess: async (_deal, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["deals"] }),
        queryClient.invalidateQueries({ queryKey: ["deal", variables.dealId] }),
        queryClient.invalidateQueries({ queryKey: ["contact-deals"] }),
        queryClient.invalidateQueries({ queryKey: ["company-deals"] }),
      ]);
      toast.success("Deal stage updated");
    },
    onError: (error) => {
      toast.error(errorMessage(error));
      void queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
  });
  const requestStageChange = (deal: Deal, stage: DealStage) => {
    if (deal.stage === stage) return;
    if (CLOSED_DEAL_STAGES.some((closedStage) => closedStage === deal.stage) && OPEN_DEAL_STAGES.some((openStage) => openStage === stage)) {
      setReopenRequest({ deal, stage });
      return;
    }
    mutation.mutate({ dealId: deal.id, stage });
  };

  if (loading) return <div className="p-6"><TableSkeleton rows={5} columns={5} /></div>;
  if (!can("deals.view")) return <PermissionDenied />;

  const companiesData = companies.data ?? [];
  const contactsData = contacts.data ?? [];
  const members = team.data ?? [];
  const activeFilters = [
    search.q && { key: "q", label: `Search: “${search.q}”` },
    search.stage && { key: "stage", label: `Stage: ${DEAL_STAGE_LABELS[search.stage]}` },
    search.assignee && { key: "assignee", label: `Owner: ${search.assignee === "me" ? "Me" : memberName(members, search.assignee, user.id)}` },
    search.company && { key: "company", label: `Company: ${companiesData.find((company) => company.id === search.company)?.name ?? "Selected company"}` },
  ].filter(Boolean) as { key: string; label: string }[];
  const addButton = canEdit ? <Button onClick={() => setAddOpen(true)}><Plus />Add deal</Button> : null;
  const currentDeals = view === "pipeline"
    ? Object.values(pipelineQuery.data ?? {}).flat()
    : listQuery.data?.data ?? [];
  const baselineTotal = hasFilters ? workspaceCount.data?.meta.total : undefined;
  const noRecordsInWorkspace = baselineTotal === 0 || (!hasFilters && !currentDeals.length && (view === "pipeline" ? pipelineQuery.isSuccess : Boolean(listQuery.data)));
  const emptyAction = canEdit ? addButton : null;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Deals" description={DESCRIPTION} actions={addButton} />

      <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-soft" aria-label="Deal search and filters">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,180px))]">
          <SearchInput aria-label="Search deals" placeholder="Search deal names" value={q} onChange={(event) => setQ(event.target.value)} />
          <FilterSelect label="Stage" allLabel="All stages" value={search.stage} options={DEAL_STAGES.map((stage) => [stage, DEAL_STAGE_LABELS[stage]] as [string, string])} onChange={(stage) => update({ stage: stage as DealStage | undefined })} />
          <FilterSelect
            label="Owner"
            allLabel="Everyone"
            value={search.assignee}
            options={[["me", "My deals"], ...members.filter((member) => member.id !== user.id).map((member) => [member.id, member.name] as [string, string])]}
            onChange={(assignee) => update({ assignee })}
          />
          <FilterSelect label="Company" allLabel="All companies" value={search.company} options={companiesData.map((company) => [company.id, company.name] as [string, string])} onChange={(company) => update({ company })} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ActiveFilters items={activeFilters} onRemove={(key) => update({ [key]: undefined })} onReset={() => void navigate({ search: {} })} />
          <div className="inline-flex shrink-0 rounded-lg bg-muted p-1" role="group" aria-label="Deal view">
            <Button type="button" size="sm" variant={view === "pipeline" ? "default" : "ghost"} aria-pressed={view === "pipeline"} onClick={() => setView("pipeline")}>
              <LayoutGrid />Pipeline
            </Button>
            <Button type="button" size="sm" variant={view === "list" ? "default" : "ghost"} aria-pressed={view === "list"} onClick={() => setView("list")}>
              <List />List
            </Button>
          </div>
        </div>
      </section>

      {view === "pipeline" ? (
        pipelineQuery.isError ? (
          pipelineQuery.error instanceof ApiError && pipelineQuery.error.status === 403
            ? <PermissionDenied />
            : <ErrorState title="We couldn't load the pipeline" description={errorMessage(pipelineQuery.error)} onRetry={() => void pipelineQuery.refetch()} />
        ) : pipelineQuery.isLoading ? (
          <div className="grid auto-cols-[minmax(270px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2">
            {OPEN_DEAL_STAGES.map((stage) => <div key={stage} className="h-72 animate-pulse rounded-xl border border-border bg-muted/40" />)}
          </div>
        ) : currentDeals.length === 0 ? (
          <EmptyState
            icon={noRecordsInWorkspace ? Handshake : SearchX}
            title={noRecordsInWorkspace ? "No deals yet" : "No deals match"}
            description={noRecordsInWorkspace ? "Add your first opportunity to start tracking the pipeline." : "Try changing your search or filters."}
            action={noRecordsInWorkspace ? emptyAction : <Button variant="secondary" onClick={() => void navigate({ search: {} })}>Reset filters</Button>}
          />
        ) : (
          <PipelineBoard
            data={pipelineQuery.data ?? {}}
            canEdit={canEdit}
            moving={mutation.isPending}
            onStageChange={requestStageChange}
            contactName={(id) => contactsData.find((contact) => contact.id === id)?.name ?? null}
            companyName={(id) => companiesData.find((company) => company.id === id)?.name ?? null}
            ownerName={(id) => memberName(members, id, user.id)}
          />
        )
      ) : listQuery.isError ? (
        listQuery.error instanceof ApiError && listQuery.error.status === 403
          ? <PermissionDenied />
          : <ErrorState title="We couldn't load your deals" description={errorMessage(listQuery.error)} onRetry={() => void listQuery.refetch()} />
      ) : !listQuery.data ? (
        <div className="p-2"><TableSkeleton rows={6} columns={7} /></div>
      ) : listQuery.data.data.length === 0 ? (
        <EmptyState
          icon={noRecordsInWorkspace ? Handshake : SearchX}
          title={noRecordsInWorkspace ? "No deals yet" : "No deals match"}
          description={noRecordsInWorkspace ? "Add your first opportunity to start tracking the pipeline." : "Try changing your search or filters."}
          action={noRecordsInWorkspace ? emptyAction : <Button variant="secondary" onClick={() => void navigate({ search: {} })}>Reset filters</Button>}
        />
      ) : (
        <DealsList
          deals={listQuery.data.data}
          total={listQuery.data.meta.total}
          page={page}
          totalPages={Math.max(1, Math.ceil(listQuery.data.meta.total / (listQuery.data.meta.limit || DEAL_PAGE_SIZE)))}
          sort={sort}
          dir={dir}
          canEdit={canEdit}
          moving={mutation.isPending}
          onSort={toggleSort}
          onPage={(nextPage) => void navigate({ search: (previous) => ({ ...previous, page: nextPage > 1 ? nextPage : undefined }) })}
          onStageChange={requestStageChange}
          contactName={(id) => contactsData.find((contact) => contact.id === id)?.name ?? null}
          companyName={(id) => companiesData.find((company) => company.id === id)?.name ?? null}
          ownerName={(id) => memberName(members, id, user.id)}
        />
      )}

      {canEdit ? <CreateDealSheet open={addOpen} onOpenChange={setAddOpen} canAssign={canAssign} /> : null}
      <ConfirmDialog
        open={Boolean(reopenRequest)}
        onOpenChange={(open) => { if (!open) setReopenRequest(null); }}
        title="Reopen this deal?"
        description={reopenRequest ? `Move “${reopenRequest.deal.title}” back to ${DEAL_STAGE_LABELS[reopenRequest.stage]}? Its closed status will be cleared by the backend.` : "Reopen this deal?"}
        confirmLabel="Reopen deal"
        onConfirm={() => {
          if (!reopenRequest) return;
          mutation.mutate({ dealId: reopenRequest.deal.id, stage: reopenRequest.stage });
          setReopenRequest(null);
        }}
      />
    </div>
  );
}

function StageBadge({ stage }: { stage: DealStage }) {
  const variant = stage === "won" ? "success" : stage === "lost" ? "destructive" : stage === "proposal" || stage === "negotiation" ? "warning" : "default";
  return <Badge variant={variant}>{DEAL_STAGE_LABELS[stage]}</Badge>;
}

function DealStageSelect({ deal, disabled, onChange }: { deal: Deal; disabled: boolean; onChange: (deal: Deal, stage: DealStage) => void }) {
  return (
    <Select value={deal.stage} disabled={disabled} onValueChange={(value) => onChange(deal, value as DealStage)}>
      <SelectTrigger aria-label={`Move ${deal.title} to stage`} className="h-8 w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{DEAL_STAGES.map((stage) => <SelectItem key={stage} value={stage}>{DEAL_STAGE_LABELS[stage]}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function PipelineBoard({
  data,
  canEdit,
  moving,
  onStageChange,
  contactName,
  companyName,
  ownerName,
}: {
  data: Partial<Record<DealStage, Deal[]>>;
  canEdit: boolean;
  moving: boolean;
  onStageChange: (deal: Deal, stage: DealStage) => void;
  contactName: (id: string | null) => string | null;
  companyName: (id: string | null) => string | null;
  ownerName: (id: string | null) => string;
}) {
  return (
    <div className="space-y-6">
      <section aria-label="Open pipeline">
        <h2 className="mb-3 text-section-title text-foreground">Open pipeline</h2>
        <div className="grid auto-cols-[minmax(270px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2">
          {OPEN_DEAL_STAGES.map((stage) => <StageColumn key={stage} stage={stage} deals={data[stage] ?? []} canEdit={canEdit} moving={moving} onStageChange={onStageChange} contactName={contactName} companyName={companyName} ownerName={ownerName} />)}
        </div>
      </section>
      <section aria-label="Closed outcomes">
        <h2 className="mb-3 text-section-title text-foreground">Closed outcomes</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {CLOSED_DEAL_STAGES.map((stage) => <StageColumn key={stage} stage={stage} deals={data[stage] ?? []} canEdit={canEdit} moving={moving} onStageChange={onStageChange} contactName={contactName} companyName={companyName} ownerName={ownerName} />)}
        </div>
      </section>
    </div>
  );
}

function StageColumn({
  stage,
  deals,
  canEdit,
  moving,
  onStageChange,
  contactName,
  companyName,
  ownerName,
}: {
  stage: DealStage;
  deals: Deal[];
  canEdit: boolean;
  moving: boolean;
  onStageChange: (deal: Deal, stage: DealStage) => void;
  contactName: (id: string | null) => string | null;
  companyName: (id: string | null) => string | null;
  ownerName: (id: string | null) => string;
}) {
  const totalByCurrency = dealTotalsByCurrency(deals);
  const totalSummary = Object.entries(totalByCurrency).map(([currency, value]) => formatDealValue(value, currency)).join(" · ");
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-muted/30" aria-label={`${DEAL_STAGE_LABELS[stage]} deals`}>
      <header className="border-b border-border bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate font-semibold text-foreground">{DEAL_STAGE_LABELS[stage]}</h3>
          <Badge variant="secondary">{deals.length}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{totalSummary ? `${totalSummary} total` : "No deal value"}</p>
      </header>
      <ul className="max-h-[70vh] min-h-32 space-y-3 overflow-y-auto p-3">
        {deals.length ? deals.map((deal) => (
          <li key={deal.id} className="space-y-3 rounded-lg border border-border bg-card p-3 shadow-sm">
            <Link to="/deals/$dealId" params={{ dealId: deal.id }} className="block truncate font-medium text-foreground hover:text-primary-deep" title={deal.title}>{deal.title}</Link>
            <p className="text-base font-semibold text-foreground">{formatDealValue(deal.value, deal.currency)}</p>
            <div className="space-y-1.5 text-sm text-muted-foreground">
              {deal.contactId ? <p className="flex min-w-0 items-center gap-2"><UserRound className="size-3.5 shrink-0" /><span className="truncate">{contactName(deal.contactId) ?? "Linked contact"}</span></p> : null}
              {deal.companyId ? <p className="flex min-w-0 items-center gap-2"><Building2 className="size-3.5 shrink-0" /><span className="truncate">{companyName(deal.companyId) ?? "Linked company"}</span></p> : null}
              <p className="truncate">Owner: {ownerName(deal.assignedTo)}</p>
              {deal.expectedCloseDate ? <p className="flex items-center gap-2"><CalendarDays className="size-3.5 shrink-0" />{formatDate(deal.expectedCloseDate)}</p> : null}
            </div>
            {canEdit ? <DealStageSelect deal={deal} disabled={moving} onChange={onStageChange} /> : <StageBadge stage={deal.stage} />}
          </li>
        )) : <li className="py-6 text-center text-sm text-muted-foreground">No deals in this stage</li>}
      </ul>
    </section>
  );
}

function DealsList({
  deals,
  total,
  page,
  totalPages,
  sort,
  dir,
  canEdit,
  moving,
  onSort,
  onPage,
  onStageChange,
  contactName,
  companyName,
  ownerName,
}: {
  deals: Deal[];
  total: number;
  page: number;
  totalPages: number;
  sort: DealSort;
  dir: string;
  canEdit: boolean;
  moving: boolean;
  onSort: (key: DealSort) => void;
  onPage: (page: number) => void;
  onStageChange: (deal: Deal, stage: DealStage) => void;
  contactName: (id: string | null) => string | null;
  companyName: (id: string | null) => string | null;
  ownerName: (id: string | null) => string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
      <table className="hidden w-full text-left text-sm xl:table">
        <thead className="border-b border-border bg-muted/40 text-label text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Deal</th>
            <SortTh label="Value" k="value" sort={sort} dir={dir} onSort={onSort} />
            <th className="px-4 py-3 font-medium">Stage</th>
            <th className="px-4 py-3 font-medium">Contact</th>
            <th className="px-4 py-3 font-medium">Company</th>
            <th className="px-4 py-3 font-medium">Owner</th>
            <SortTh label="Expected close" k="expectedCloseDate" sort={sort} dir={dir} onSort={onSort} />
            <th className="px-4 py-3 font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {deals.map((deal) => (
            <tr key={deal.id} className="border-b border-border last:border-0 hover:bg-muted/30">
              <td className="max-w-[220px] px-4 py-3"><Link to="/deals/$dealId" params={{ dealId: deal.id }} className="block truncate font-medium text-foreground hover:text-primary-deep">{deal.title}</Link></td>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">{formatDealValue(deal.value, deal.currency)}</td>
              <td className="min-w-40 px-4 py-3">{canEdit ? <DealStageSelect deal={deal} disabled={moving} onChange={onStageChange} /> : <StageBadge stage={deal.stage} />}</td>
              <td className="max-w-40 truncate px-4 py-3 text-muted-foreground">{contactName(deal.contactId) ?? "—"}</td>
              <td className="max-w-40 truncate px-4 py-3 text-muted-foreground">{companyName(deal.companyId) ?? "—"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{ownerName(deal.assignedTo)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(deal.expectedCloseDate)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(deal.updatedAt ?? deal.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-border xl:hidden">
        {deals.map((deal) => (
          <li key={deal.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <Link to="/deals/$dealId" params={{ dealId: deal.id }} className="min-w-0 truncate font-medium text-foreground hover:text-primary-deep">{deal.title}</Link>
              <span className="shrink-0 font-semibold text-foreground">{formatDealValue(deal.value, deal.currency)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
              <span>{contactName(deal.contactId) ?? "No contact"}</span>
              <span>{companyName(deal.companyId) ?? "No company"}</span>
              <span>{ownerName(deal.assignedTo)}</span>
              <span>{deal.expectedCloseDate ? formatDate(deal.expectedCloseDate) : "No close date"}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              {canEdit ? <div className="min-w-36 flex-1"><DealStageSelect deal={deal} disabled={moving} onChange={onStageChange} /></div> : <StageBadge stage={deal.stage} />}
              <span className="text-xs text-muted-foreground">Updated {formatDate(deal.updatedAt ?? deal.createdAt)}</span>
            </div>
          </li>
        ))}
      </ul>
      <Pager total={total} page={page} totalPages={totalPages} noun={["deal", "deals"]} onPage={onPage} />
    </div>
  );
}

function CreateDealSheet({ open, onOpenChange, canAssign }: { open: boolean; onOpenChange: (open: boolean) => void; canAssign: boolean }) {
  const { user } = useWorkspace();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: (fields: DealFields) => api<Deal>("/deals", { method: "POST", body: toDealBody(fields, canAssign) }),
    onSuccess: async (deal) => {
      await queryClient.invalidateQueries({ queryKey: ["deals"] });
      toast.success("Deal added");
      onOpenChange(false);
      void navigate({ to: "/deals/$dealId", params: { dealId: deal.id } });
    },
    onError: (error) => {
      setServerErrors(fieldErrors(error));
      toast.error(errorMessage(error));
    },
  });
  const initial: DealFields = { title: "", value: "", currency: "NGN", stage: "new", expectedCloseDate: "", notes: "", contactId: "", companyId: "", assignedTo: user.id };

  return (
    <Sheet open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6">
          <SheetTitle>Add deal</SheetTitle>
          <SheetDescription>A deal name and value are required; the remaining details can be added later.</SheetDescription>
        </SheetHeader>
        {open ? <DealForm key={open ? "open" : "closed"} initial={initial} submitting={mutation.isPending} submitLabel="Add deal" serverErrors={serverErrors} canAssign={canAssign} onSubmit={(fields) => mutation.mutate(fields)} onCancel={() => onOpenChange(false)} /> : null}
      </SheetContent>
    </Sheet>
  );
}