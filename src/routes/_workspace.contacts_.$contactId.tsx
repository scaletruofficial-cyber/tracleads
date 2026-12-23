import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Pencil, SearchX, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { RecordActivity } from "@/components/activity/record-activity";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { DetailSkeleton } from "@/components/app/skeletons";
import { ContactForm, useCompany } from "@/components/crm/crm-forms";
import { DetailItem } from "@/components/crm/list-kit";
import { RelatedDeals } from "@/components/deals/related-deals";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/contexts/workspace";
import { api, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import { changedFields, toContactBody, websiteHost, type Contact, type ContactFields } from "@/lib/crm";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

export const Route = createFileRoute("/_workspace/contacts_/$contactId")({
  head: () => ({
    meta: [
      { title: "Contact details — Tracleads" },
      { name: "description", content: "Review a contact, their company and how to reach them." },
      { property: "og:title", content: "Contact details — Tracleads" },
      { property: "og:description", content: "Review a contact, their company and how to reach them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ContactDetailPage,
});

function toFields(c: Contact): ContactFields {
  return { assignedTo: c.assignedTo ?? "", name: c.name, email: c.email ?? "", phone: c.phone ?? "", title: c.title ?? "", companyId: c.companyId ?? "", notes: c.notes ?? "" };
}

function ContactDetailPage() {
  const { contactId } = Route.useParams();
  const { user, can, loading } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [editBaseline, setEditBaseline] = useState<ContactFields | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const query = useQuery({
    queryKey: ["contact", contactId],
    queryFn: () => api<Contact>(`/contacts/${contactId}`),
    enabled: !loading && can("contacts.view"),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const contact = query.data;
  const company = useCompany(contact?.companyId);
  const team = useTeamMembers(!loading && can("team.view"));

  const invalidateAll = () =>
    Promise.all(["contact", "contacts", "companies", "company", "company-contacts"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Contact>(`/contacts/${contactId}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Contact saved");
      setEditing(false);
      setServerErrors({});
    },
    onError: async (e) => {
      setServerErrors(fieldErrors(e));
      if (e instanceof ApiError && e.status === 404) toast.error("This contact was removed by someone else.");
      else if (e instanceof ApiError && e.code === "INVALID_REFERENCE") toast.error("That company is no longer available. Pick another.");
      else toast.error(errorMessage(e));
      await queryClient.invalidateQueries({ queryKey: ["contact", contactId] });
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/contacts/${contactId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Contact deleted");
      void navigate({ to: "/contacts" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (loading) return <div className="p-6"><DetailSkeleton /></div>;
  if (!can("contacts.view")) return <PermissionDenied />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 403) return <PermissionDenied />;
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="p-6">
        {notFound ? (
          <EmptyState icon={SearchX} title="Contact not found" description="This contact no longer exists or you can't access it." action={<Button variant="secondary" asChild><Link to="/contacts">Back to contacts</Link></Button>} />
        ) : (
          <ErrorState title="We couldn't load this contact" description={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        )}
      </div>
    );
  }
  if (!contact) return <div className="p-6"><DetailSkeleton /></div>;

  const editable = can("contacts.edit");
  const initial = editBaseline ?? toFields(contact);

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={contact.name}
        backTo="/contacts"
        backLabel="Back to contacts"
        {...(contact.title ? { description: contact.title } : {})}
        actions={
          <>
            {editable && !editing ? (
              <Button variant="secondary" onClick={() => { setEditBaseline(toFields(contact)); setServerErrors({}); setEditing(true); }}>
                <Pencil />
                Edit contact
              </Button>
            ) : null}
            {can("contacts.delete") ? (
              <Button variant="ghost" onClick={() => setDeleting(true)} aria-label="Delete contact">
                <Trash2 />
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 p-1">
          {editing ? (
            <>
              <h2 className="mb-4 text-section-title text-foreground">Edit contact</h2>
              <ContactForm
                key={contact.id}
                initial={initial}
                selfId={contact.id}
                submitting={save.isPending}
                submitLabel="Save changes"
                serverErrors={serverErrors}
                onSubmit={(v) => {
                  const diff = changedFields(toContactBody(initial), toContactBody(v));
                  if (!Object.keys(diff).length) return setEditing(false);
                  save.mutate(diff);
                }}
                onCancel={() => setEditing(false)}
              />
            </>
          ) : (
            <>
              <h2 className="mb-4 text-section-title text-foreground">Details</h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                <DetailItem label="Email">{contact.email ? <a className="text-primary-deep hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a> : "—"}</DetailItem>
                <DetailItem label="Phone">{contact.phone ? <a className="text-primary-deep hover:underline" href={`tel:${contact.phone}`}>{contact.phone}</a> : "—"}</DetailItem>
                <DetailItem label="Job title" value={contact.title} />
                <DetailItem label="Owner" value={memberName(team.data ?? [], contact.assignedTo, user.id)} />
                <DetailItem label="Created" value={formatDate(contact.createdAt, true)} />
                <DetailItem label="Last updated" value={formatDate(contact.updatedAt, true)} />
                <DetailItem label="Notes" value={contact.notes} wide />
              </dl>
            </>
          )}
        </section>

        <aside>
          <section className="space-y-3 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
            <h2 className="text-section-title text-foreground">Company</h2>
            {!contact.companyId ? (
              <p className="text-sm text-muted-foreground">Not linked to a company.{editable ? " Edit the contact to link one." : ""}</p>
            ) : company.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : company.data ? (
              <Link to="/companies/$companyId" params={{ companyId: company.data.id }} className="flex items-start gap-3 rounded-lg border border-border p-3 hover:bg-muted/30">
                <Building2 className="mt-0.5 size-4 text-primary" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{company.data.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{[company.data.industry, company.data.website ? websiteHost(company.data.website) : null].filter(Boolean).join(" · ") || "View company"}</span>
                </span>
              </Link>
            ) : (
              <p className="text-sm text-muted-foreground">The linked company is no longer available.</p>
            )}
          </section>
        </aside>
      </div>

      {can("deals.view") ? <RelatedDeals contactId={contact.id} /> : null}

      <RecordActivity kind="contact" id={contact.id} />

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this contact?"
        description="This permanently removes the contact for everyone in your workspace. Their company is not affected."
        confirmLabel="Delete contact"
        tone="destructive"
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
