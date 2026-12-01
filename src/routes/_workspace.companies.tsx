import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Plus, SearchX } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { SearchInput } from "@/components/app/search-input";
import { TableSkeleton } from "@/components/app/skeletons";
import { CompanyForm, EMPTY_COMPANY } from "@/components/crm/crm-forms";
import { ActiveFilters, FilterSelect, Pager, SortTh, useDebouncedQ } from "@/components/crm/list-kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/workspace";
import { api, apiList, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import {
  CRM_PAGE_SIZE,
  CRM_SORT_LABEL,
  CRM_SORTS,
  companiesSearchSchema,
  crmApiSort,
  toCompanyBody,
  websiteHost,
  type Company,
  type CompanyFields,
  type Contact,
  type CrmSort,
} from "@/lib/crm";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

const DESCRIPTION = "Organise the organisations connected to your workspace.";

export const Route = createFileRoute("/_workspace/companies")({
  validateSearch: (search) => companiesSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Companies — Tracleads" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Companies — Tracleads" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CompaniesPage,
});

function CompaniesPage() {
  const { user, can, loading } = useWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/companies" });
  const [addOpen, setAddOpen] = useState(false);
  const commitQ = useCallback((q: string | undefined) => void navigate({ search: (p) => ({ ...p, q, page: undefined }), replace: true }), [navigate]);
  const [q, setQ] = useDebouncedQ(search.q, commitQ);

  const page = search.page ?? 1;
  const listQuery = useQuery({
    queryKey: ["companies", "list", search],
    queryFn: () =>
      apiList<Company>("/companies", {
        page,
        limit: CRM_PAGE_SIZE,
        sort: crmApiSort(search.sort, search.dir),
        q: search.q,
        assignedTo: search.assignee,
      }),
    enabled: !loading && can("companies.view"),
    placeholderData: keepPreviousData,
  });
  const team = useTeamMembers(!loading && can("team.view"));
  const members = team.data ?? [];

  if (loading) return <div className="p-6"><TableSkeleton rows={6} columns={5} /></div>;
  if (!can("companies.view")) return <PermissionDenied />;

  const canCreate = can("companies.edit");
  const sort: CrmSort = search.sort ?? "createdAt";
  const dir = search.dir ?? (sort === "name" ? "asc" : "desc");
  const update = (patch: Partial<typeof search>) => void navigate({ search: (p) => ({ ...p, ...patch, page: undefined }) });
  const toggleSort = (k: CrmSort) => update(sort === k ? { sort: k, dir: dir === "asc" ? "desc" : "asc" } : { sort: k, dir: undefined });
  const filtered = Boolean(search.q || search.assignee);
  const active = [
    search.q && { key: "q", label: `Search: “${search.q}”` },
    search.assignee && { key: "assignee", label: `Owner: ${search.assignee === "me" ? "Me" : memberName(members, search.assignee, user.id)}` },
  ].filter(Boolean) as { key: string; label: string }[];

  const data = listQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.meta.total / (data.meta.limit || CRM_PAGE_SIZE))) : 1;
  const addButton = canCreate ? (
    <Button onClick={() => setAddOpen(true)}>
      <Plus />
      Add company
    </Button>
  ) : null;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Companies" description={DESCRIPTION} actions={addButton} />

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-soft">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_repeat(2,minmax(0,180px))]">
          <SearchInput aria-label="Search companies" placeholder="Search name, industry or website" value={q} onChange={(e) => setQ(e.target.value)} />
          <FilterSelect
            label="Owner"
            allLabel="Everyone"
            value={search.assignee}
            options={[["me", "My companies"], ...members.filter((m) => m.id !== user.id).map((m) => [m.id, m.name] as [string, string])]}
            onChange={(v) => update({ assignee: v })}
          />
          <Select value={sort} onValueChange={(v) => update({ sort: v as CrmSort, dir: undefined })}>
            <SelectTrigger aria-label="Sort by"><SelectValue /></SelectTrigger>
            <SelectContent>{CRM_SORTS.map((s) => <SelectItem key={s} value={s}>Sort: {CRM_SORT_LABEL[s]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <ActiveFilters items={active} onRemove={(k) => update({ [k]: undefined })} onReset={() => void navigate({ search: {} })} />
      </div>

      {listQuery.isError ? (
        listQuery.error instanceof ApiError && listQuery.error.status === 403 ? <PermissionDenied /> : <ErrorState title="We couldn't load your companies" description={errorMessage(listQuery.error)} onRetry={() => void listQuery.refetch()} />
      ) : !data ? (
        <TableSkeleton rows={6} columns={5} />
      ) : data.data.length === 0 && !filtered ? (
        <EmptyState
          icon={Building2}
          title="No companies yet"
          description={canCreate ? "Add a company to group the people who work there." : "When your team adds companies, they'll appear here."}
          action={addButton}
        />
      ) : data.data.length === 0 ? (
        <EmptyState icon={SearchX} title="No companies match" description="Try a different search or clear your filters." action={<Button variant="secondary" onClick={() => void navigate({ search: {} })}>Reset filters</Button>} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <table className="hidden w-full text-left text-sm lg:table">
            <thead className="border-b border-border bg-muted/40 text-label text-muted-foreground">
              <tr>
                <SortTh label="Company" k="name" sort={sort} dir={dir} onSort={toggleSort} />
                <th className="px-4 py-3 font-medium">Website</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Contacts</th>
                <SortTh label="Created" k="createdAt" sort={sort} dir={dir} onSort={toggleSort} />
              </tr>
            </thead>
            <tbody>
              {data.data.map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="max-w-[240px] px-4 py-3">
                    <Link to="/companies/$companyId" params={{ companyId: c.id }} className="block truncate font-medium text-foreground hover:text-primary-deep" title={c.name}>{c.name}</Link>
                    {c.industry ? <span className="block truncate text-muted-foreground">{c.industry}</span> : null}
                  </td>
                  <td className="max-w-[200px] truncate px-4 py-3 text-muted-foreground">{websiteHost(c.website)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground"><CompanyContactCount company={c} /></td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-border lg:hidden">
            {data.data.map((c) => (
              <li key={c.id}>
                <Link to="/companies/$companyId" params={{ companyId: c.id }} className="block space-y-1 p-4 hover:bg-muted/30">
                  <span className="block truncate font-medium text-foreground">{c.name}</span>
                  <p className="truncate text-sm text-muted-foreground">{[c.industry, c.website ? websiteHost(c.website) : null].filter(Boolean).join(" · ") || "No details yet"}</p>
                  <p className="text-sm text-muted-foreground"><CompanyContactCount company={c} /> contacts</p>
                </Link>
              </li>
            ))}
          </ul>
          <Pager total={data.meta.total} page={page} totalPages={totalPages} noun={["company", "companies"]} onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />
        </div>
      )}

      {canCreate ? <AddCompanySheet open={addOpen} onOpenChange={setAddOpen} /> : null}
    </div>
  );
}

function CompanyContactCount({ company }: { company: Company }) {
  const { can } = useWorkspace();
  const count = useQuery({
    queryKey: ["company-contacts", company.id, "count"],
    queryFn: () => apiList<Contact>("/contacts", { companyId: company.id, limit: 1 }).then((r) => r.meta.total),
    enabled: can("contacts.view") && company.contactCount === undefined,
    staleTime: 30_000,
  });
  return <span>{company.contactCount ?? count.data ?? (count.isFetching ? "…" : "—")}</span>;
}

function AddCompanySheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: (v: CompanyFields) => api<Company>("/companies", { method: "POST", body: toCompanyBody(v) }),
    onSuccess: async (company) => {
      await queryClient.invalidateQueries({ queryKey: ["companies"] });
      toast.success("Company added");
      onOpenChange(false);
      void navigate({ to: "/companies/$companyId", params: { companyId: company.id } });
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
          <SheetTitle>Add company</SheetTitle>
          <SheetDescription>Only the company name is required.</SheetDescription>
        </SheetHeader>
        {open ? (
          <CompanyForm initial={EMPTY_COMPANY} submitting={mutation.isPending} submitLabel="Add company" serverErrors={serverErrors} onSubmit={(v) => mutation.mutate(v)} onCancel={() => onOpenChange(false)} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
