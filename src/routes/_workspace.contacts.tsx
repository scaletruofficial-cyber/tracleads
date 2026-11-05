import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Contact as ContactIcon, Plus, SearchX } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { SearchInput } from "@/components/app/search-input";
import { TableSkeleton } from "@/components/app/skeletons";
import { ContactForm, EMPTY_CONTACT, useCompanyOptions } from "@/components/crm/crm-forms";
import { ActiveFilters, FilterSelect, Pager, SortTh, useDebouncedQ } from "@/components/crm/list-kit";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/workspace";
import { api, apiList, errorMessage, fieldErrors } from "@/lib/api";
import {
  CRM_PAGE_SIZE,
  CRM_SORT_LABEL,
  CRM_SORTS,
  contactsSearchSchema,
  crmApiSort,
  toContactBody,
  type Contact,
  type ContactFields,
  type CrmSort,
} from "@/lib/crm";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

const DESCRIPTION = "Organise the people connected to your business.";

export const Route = createFileRoute("/_workspace/contacts")({
  validateSearch: (search) => contactsSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Contacts — Tracleads" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Contacts — Tracleads" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContactsPage,
});

function ContactsPage() {
  const { user, can, loading } = useWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/contacts" });
  const [addOpen, setAddOpen] = useState(false);
  const commitQ = useCallback((q: string | undefined) => void navigate({ search: (p) => ({ ...p, q, page: undefined }), replace: true }), [navigate]);
  const [q, setQ] = useDebouncedQ(search.q, commitQ);

  const page = search.page ?? 1;
  const allowed = !loading && can("contacts.view");
  const listQuery = useQuery({
    queryKey: ["contacts", search],
    queryFn: () =>
      apiList<Contact>("/contacts", {
        page,
        limit: CRM_PAGE_SIZE,
        sort: crmApiSort(search.sort, search.dir),
        q: search.q,
        companyId: search.company,
        assignedTo: search.assignee,
      }),
    enabled: allowed,
    placeholderData: keepPreviousData,
  });
  const companies = useCompanyOptions(allowed);
  const team = useTeamMembers(!loading && can("team.view"));
  const members = team.data ?? [];
  const companyName = (id: string | null) => (id ? (companies.data?.find((c) => c.id === id)?.name ?? "Company") : null);

  if (loading) return <div className="p-6"><TableSkeleton rows={6} columns={5} /></div>;
  if (!can("contacts.view")) return <PermissionDenied />;

  const canCreate = can("contacts.edit");
  const sort: CrmSort = search.sort ?? "createdAt";
  const dir = search.dir ?? (sort === "name" ? "asc" : "desc");
  const update = (patch: Partial<typeof search>) => void navigate({ search: (p) => ({ ...p, ...patch, page: undefined }) });
  const toggleSort = (k: CrmSort) => update(sort === k ? { sort: k, dir: dir === "asc" ? "desc" : "asc" } : { sort: k, dir: undefined });
  const filtered = Boolean(search.q || search.company || search.assignee);
  const active = [
    search.q && { key: "q", label: `Search: “${search.q}”` },
    search.company && { key: "company", label: `Company: ${companyName(search.company)}` },
    search.assignee && { key: "assignee", label: `Owner: ${search.assignee === "me" ? "Me" : memberName(members, search.assignee, user.id)}` },
  ].filter(Boolean) as { key: string; label: string }[];

  const data = listQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.meta.total / (data.meta.limit || CRM_PAGE_SIZE))) : 1;
  const addButton = canCreate ? (
    <Button onClick={() => setAddOpen(true)}>
      <Plus />
      Add contact
    </Button>
  ) : null;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Contacts" description={DESCRIPTION} actions={addButton} />

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-soft">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,180px))]">
          <SearchInput aria-label="Search contacts" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          <FilterSelect label="Company" allLabel="All companies" value={search.company} options={(companies.data ?? []).map((c) => [c.id, c.name])} onChange={(v) => update({ company: v })} />
          <FilterSelect
            label="Owner"
            allLabel="Everyone"
            value={search.assignee}
            options={[["me", "My contacts"], ...members.filter((m) => m.id !== user.id).map((m) => [m.id, m.name] as [string, string])]}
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
        <ErrorState title="We couldn't load your contacts" description={errorMessage(listQuery.error)} onRetry={() => void listQuery.refetch()} />
      ) : !data ? (
        <TableSkeleton rows={6} columns={5} />
      ) : data.data.length === 0 && !filtered ? (
        <EmptyState
          icon={ContactIcon}
          title="No contacts yet"
          description={canCreate ? "Add the people you work with and link them to their companies." : "When your team adds contacts, they'll appear here."}
          action={addButton}
        />
      ) : data.data.length === 0 ? (
        <EmptyState icon={SearchX} title="No contacts match" description="Try a different search or clear your filters." action={<Button variant="secondary" onClick={() => void navigate({ search: {} })}>Reset filters</Button>} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <table className="hidden w-full text-left text-sm lg:table">
            <thead className="border-b border-border bg-muted/40 text-label text-muted-foreground">
              <tr>
                <SortTh label="Name" k="name" sort={sort} dir={dir} onSort={toggleSort} />
                <th className="px-4 py-3 font-medium">Email & phone</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <SortTh label="Created" k="createdAt" sort={sort} dir={dir} onSort={toggleSort} />
              </tr>
            </thead>
            <tbody>
              {data.data.map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="max-w-[220px] px-4 py-3">
                    <Link to="/contacts/$contactId" params={{ contactId: c.id }} className="block truncate font-medium text-foreground hover:text-primary-deep" title={c.name}>{c.name}</Link>
                    {c.title ? <span className="block truncate text-muted-foreground">{c.title}</span> : null}
                  </td>
                  <td className="max-w-[240px] px-4 py-3 text-muted-foreground">
                    <span className="block truncate">{c.email ?? "—"}</span>
                    {c.phone ? <span className="block truncate">{c.phone}</span> : null}
                  </td>
                  <td className="max-w-[200px] px-4 py-3">
                    {c.companyId ? (
                      <Link to="/companies/$companyId" params={{ companyId: c.companyId }} className="block truncate text-foreground hover:text-primary-deep">{companyName(c.companyId)}</Link>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{memberName(members, c.assignedTo, user.id)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-border lg:hidden">
            {data.data.map((c) => (
              <li key={c.id}>
                <Link to="/contacts/$contactId" params={{ contactId: c.id }} className="block space-y-1 p-4 hover:bg-muted/30">
                  <span className="block truncate font-medium text-foreground">{c.name}</span>
                  <p className="truncate text-sm text-muted-foreground">{c.email ?? c.phone ?? "No email or phone"}</p>
                  <p className="truncate text-sm text-muted-foreground">{[c.title, companyName(c.companyId)].filter(Boolean).join(" · ") || "No company"}</p>
                </Link>
              </li>
            ))}
          </ul>
          <Pager total={data.meta.total} page={page} totalPages={totalPages} noun={["contact", "contacts"]} onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />
        </div>
      )}

      {canCreate ? <AddContactSheet open={addOpen} onOpenChange={setAddOpen} /> : null}
    </div>
  );
}

export function AddContactSheet({ open, onOpenChange, companyId }: { open: boolean; onOpenChange: (o: boolean) => void; companyId?: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: (v: ContactFields) => api<Contact>("/contacts", { method: "POST", body: toContactBody(v) }),
    onSuccess: async (contact) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        queryClient.invalidateQueries({ queryKey: ["companies"] }),
        queryClient.invalidateQueries({ queryKey: ["company-contacts"] }),
      ]);
      toast.success("Contact added");
      onOpenChange(false);
      if (!companyId) void navigate({ to: "/contacts/$contactId", params: { contactId: contact.id } });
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
          <SheetTitle>Add contact</SheetTitle>
          <SheetDescription>Only the name is required. Add an email or phone so your team can reach them.</SheetDescription>
        </SheetHeader>
        {open ? (
          <ContactForm
            initial={{ ...EMPTY_CONTACT, companyId: companyId ?? "" }}
            submitting={mutation.isPending}
            submitLabel="Add contact"
            serverErrors={serverErrors}
            onSubmit={(v) => mutation.mutate(v)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
