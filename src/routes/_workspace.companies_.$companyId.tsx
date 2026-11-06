import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, SearchX, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { DetailSkeleton } from "@/components/app/skeletons";
import { AddContactSheet } from "@/components/crm/add-contact-sheet";
import { CompanyForm } from "@/components/crm/crm-forms";
import { DetailItem } from "@/components/crm/list-kit";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/workspace";
import { api, apiList, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import { changedFields, toCompanyBody, type Company, type CompanyFields, type Contact } from "@/lib/crm";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

export const Route = createFileRoute("/_workspace/companies_/$companyId")({
  head: () => ({
    meta: [
      { title: "Company details — Tracleads" },
      { name: "description", content: "Review a company and the people who work there." },
      { property: "og:title", content: "Company details — Tracleads" },
      { property: "og:description", content: "Review a company and the people who work there." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CompanyDetailPage,
});

function toFields(c: Company): CompanyFields {
  return { name: c.name, website: c.website ?? "", industry: c.industry ?? "", phone: c.phone ?? "", notes: c.notes ?? "" };
}

function CompanyDetailPage() {
  const { companyId } = Route.useParams();
  const { user, can, loading } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const allowed = !loading && can("companies.view");

  const query = useQuery({
    queryKey: ["company", companyId],
    queryFn: () => api<Company>(`/companies/${companyId}`),
    enabled: allowed,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const contacts = useQuery({
    queryKey: ["company-contacts", companyId],
    queryFn: () => apiList<Contact>("/contacts", { companyId, limit: 100, sort: "name" }),
    enabled: allowed && can("contacts.view"),
  });
  const team = useTeamMembers(!loading && can("team.view"));

  const invalidateAll = () => Promise.all(["company", "companies", "contact", "contacts"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Company>(`/companies/${companyId}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Company saved");
      setEditing(false);
      setServerErrors({});
    },
    onError: async (e) => {
      setServerErrors(fieldErrors(e));
      toast.error(e instanceof ApiError && e.status === 404 ? "This company was removed by someone else." : errorMessage(e));
      await queryClient.invalidateQueries({ queryKey: ["company", companyId] });
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/companies/${companyId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Company deleted");
      void navigate({ to: "/companies" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (loading) return <div className="p-6"><DetailSkeleton /></div>;
  if (!can("companies.view")) return <PermissionDenied />;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="p-6">
        {notFound ? (
          <EmptyState icon={SearchX} title="Company not found" description="This company no longer exists or you can't access it." action={<Button variant="secondary" asChild><Link to="/companies">Back to companies</Link></Button>} />
        ) : (
          <ErrorState title="We couldn't load this company" description={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        )}
      </div>
    );
  }
  const company = query.data;
  if (!company) return <div className="p-6"><DetailSkeleton /></div>;

  const editable = can("companies.edit");
  const linked = contacts.data?.meta.total ?? 0;
  const blockDelete = contacts.isLoading || contacts.isError || linked > 0;
  const initial = toFields(company);

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={company.name}
        backTo="/companies"
        backLabel="Back to companies"
        {...(company.industry ? { description: company.industry } : {})}
        actions={
          <>
            {editable && !editing ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil />
                Edit company
              </Button>
            ) : null}
            {can("companies.delete") ? (
              <Button variant="ghost" onClick={() => setDeleting(true)} aria-label="Delete company">
                <Trash2 />
              </Button>
            ) : null}
          </>
        }
      />

      <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
        {editing ? (
          <>
            <h2 className="mb-4 text-section-title text-foreground">Edit company</h2>
            <CompanyForm
              initial={initial}
              submitting={save.isPending}
              submitLabel="Save changes"
              serverErrors={serverErrors}
              onSubmit={(v) => {
                const diff = changedFields(toCompanyBody(initial), toCompanyBody(v));
                if (!Object.keys(diff).length) return setEditing(false);
                save.mutate(diff);
              }}
              onCancel={() => setEditing(false)}
            />
          </>
        ) : (
          <>
            <h2 className="mb-4 text-section-title text-foreground">Details</h2>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <DetailItem label="Website">
                {company.website ? <a className="text-primary-deep hover:underline" href={company.website} target="_blank" rel="noopener noreferrer">{company.website.replace(/^https?:\/\//, "")}</a> : "—"}
              </DetailItem>
              <DetailItem label="Business phone">{company.phone ? <a className="text-primary-deep hover:underline" href={`tel:${company.phone}`}>{company.phone}</a> : "—"}</DetailItem>
              <DetailItem label="Industry" value={company.industry} />
              <DetailItem label="Owner" value={memberName(team.data ?? [], company.assignedTo, user.id)} />
              <DetailItem label="Created" value={formatDate(company.createdAt, true)} />
              <DetailItem label="Last updated" value={formatDate(company.updatedAt, true)} />
              <div className="sm:col-span-2 lg:col-span-3"><DetailItem label="Notes" value={company.notes} /></div>
            </dl>
          </>
        )}
      </section>

      {can("contacts.view") ? (
        <section className="rounded-xl border border-border bg-card shadow-soft">
          <div className="flex items-center justify-between gap-3 border-b border-border p-5">
            <h2 className="text-section-title text-foreground">Contacts{contacts.data ? ` (${linked})` : ""}</h2>
            {can("contacts.edit") ? (
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus />
                Add contact
              </Button>
            ) : null}
          </div>
          {contacts.isError ? (
            <div className="p-5"><ErrorState title="We couldn't load the contacts" description={errorMessage(contacts.error)} onRetry={() => void contacts.refetch()} /></div>
          ) : !contacts.data ? (
            <p className="p-5 text-sm text-muted-foreground">Loading…</p>
          ) : contacts.data.data.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No one from this company is in your contacts yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {contacts.data.data.map((c) => (
                <li key={c.id}>
                  <Link to="/contacts/$contactId" params={{ contactId: c.id }} className="flex flex-col gap-0.5 px-5 py-3 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground">{c.name}</span>
                      {c.title ? <span className="block truncate text-sm text-muted-foreground">{c.title}</span> : null}
                    </span>
                    <span className="truncate text-sm text-muted-foreground">{c.email ?? c.phone ?? ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <AddContactSheet open={adding} onOpenChange={setAdding} companyId={company.id} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={blockDelete ? "This company still has contacts" : "Delete this company?"}
        description={
          blockDelete
            ? `${linked || "Some"} contact${linked === 1 ? " is" : "s are"} linked to this company. Move them to another company or unlink them first, so no contact is left pointing at a missing company.`
            : "This permanently removes the company for everyone in your workspace."
        }
        confirmLabel={blockDelete ? "OK" : "Delete company"}
        tone={blockDelete ? "default" : "destructive"}
        onConfirm={() => (blockDelete ? setDeleting(false) : remove.mutate())}
      />
    </div>
  );
}
