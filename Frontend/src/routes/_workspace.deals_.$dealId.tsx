import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpLeft, Building2, CalendarDays, Handshake, Pencil, Trash2, Trophy, UserRound, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { RecordActivity } from "@/components/activity/record-activity";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { DetailSkeleton } from "@/components/app/skeletons";
import { DetailItem } from "@/components/crm/list-kit";
import { DealForm } from "@/components/deals/deal-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useWorkspace } from "@/contexts/workspace";
import { api, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import type { Company, Contact } from "@/lib/crm";
import {
  CLOSED_DEAL_STAGES,
  DEAL_STAGE_LABELS,
  DEAL_STAGES,
  OPEN_DEAL_STAGES,
  changedDealFields,
  dealToFields,
  formatDealValue,
  type Deal,
  type DealFields,
  type DealStage,
  toDealBody,
} from "@/lib/deals";
import { formatDate } from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

type ReopenRequest = { stage: DealStage; fields?: DealFields } | null;

export const Route = createFileRoute("/_workspace/deals_/$dealId")({
  head: () => ({
    meta: [
      { title: "Deal details — Tracleads" },
      { name: "description", content: "Review a sales opportunity, its value, stage and linked records." },
      { property: "og:title", content: "Deal details — Tracleads" },
      { property: "og:description", content: "Review a sales opportunity, its value, stage and linked records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DealDetailPage,
});

function DealDetailPage() {
  const { dealId } = Route.useParams();
  const { user, can, loading } = useWorkspace();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [baseline, setBaseline] = useState<DealFields | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [reopenRequest, setReopenRequest] = useState<ReopenRequest>(null);
  const allowed = !loading && can("deals.view");
  const dealQuery = useQuery({
    queryKey: ["deal", dealId],
    queryFn: () => api<Deal>(`/deals/${dealId}`),
    enabled: allowed,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  const deal = dealQuery.data;
  const contactId = deal?.contactId ?? "";
  const companyId = deal?.companyId ?? "";
  const contactQuery = useQuery({
    queryKey: ["contact", contactId],
    queryFn: () => api<Contact>(`/contacts/${contactId}`),
    enabled: allowed && Boolean(contactId),
  });
  const companyQuery = useQuery({
    queryKey: ["company", companyId],
    queryFn: () => api<Company>(`/companies/${companyId}`),
    enabled: allowed && Boolean(companyId),
  });
  const canEdit = can("deals.edit");
  const canAssign = can("team.view");
  const team = useTeamMembers(allowed && canAssign);
  const invalidate = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["deal", dealId] }),
    queryClient.invalidateQueries({ queryKey: ["deals"] }),
    queryClient.invalidateQueries({ queryKey: ["contact-deals"] }),
    queryClient.invalidateQueries({ queryKey: ["company-deals"] }),
  ]);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Deal>(`/deals/${dealId}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Deal saved");
      setEditing(false);
      setBaseline(null);
      setServerErrors({});
    },
    onError: async (error) => {
      setServerErrors(fieldErrors(error));
      if (error instanceof ApiError && error.status === 404) toast.error("This deal was removed by someone else.");
      else if (error instanceof ApiError && error.code === "INVALID_REFERENCE") toast.error("A linked record or owner is no longer available. Review the selections and try again.");
      else toast.error(errorMessage(error));
      await queryClient.invalidateQueries({ queryKey: ["deal", dealId] });
    },
  });
  const changeStage = useMutation({
    mutationFn: (stage: DealStage) => api<Deal>(`/deals/${dealId}`, { method: "PATCH", body: { stage } }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Deal stage updated");
    },
    onError: async (error) => {
      toast.error(errorMessage(error));
      await queryClient.invalidateQueries({ queryKey: ["deal", dealId] });
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/deals/${dealId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Deal deleted");
      void navigate({ to: "/deals" });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  if (loading) return <div className="p-6"><DetailSkeleton /></div>;
  if (!can("deals.view")) return <PermissionDenied />;
  if (dealQuery.isError) {
    if (dealQuery.error instanceof ApiError && dealQuery.error.status === 403) return <PermissionDenied />;
    const notFound = dealQuery.error instanceof ApiError && dealQuery.error.status === 404;
    return (
      <div className="p-6">
        {notFound
          ? <EmptyState icon={Handshake} title="Deal not found" description="This deal no longer exists or you can't access it." action={<Button variant="secondary" asChild><Link to="/deals"><ArrowUpLeft />Back to deals</Link></Button>} />
          : <ErrorState title="We couldn't load this deal" description={errorMessage(dealQuery.error)} onRetry={() => void dealQuery.refetch()} />}
      </div>
    );
  }
  if (!deal) return <div className="p-6"><DetailSkeleton /></div>;

  const initial = baseline ?? dealToFields(deal);
  const closed = CLOSED_DEAL_STAGES.some((closedStage) => closedStage === deal.stage);
  const owner = memberName(team.data ?? [], deal.assignedTo, user.id);
  const saveFields = (fields: DealFields) => {
    const before = toDealBody(dealToFields(deal), canAssign);
    const after = toDealBody(fields, canAssign);
    const diff = changedDealFields(before, after);
    if (!Object.keys(diff).length) {
      setEditing(false);
      setBaseline(null);
      return;
    }
    save.mutate(diff);
  };
  const requestStage = (stage: DealStage) => {
    if (stage === deal.stage) return;
    if (closed && OPEN_DEAL_STAGES.some((openStage) => openStage === stage)) {
      setReopenRequest({ stage });
      return;
    }
    changeStage.mutate(stage);
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={deal.title}
        backTo="/deals"
        backLabel="Back to deals"
        status={<Badge variant={deal.stage === "won" ? "success" : deal.stage === "lost" ? "destructive" : "default"}>{DEAL_STAGE_LABELS[deal.stage]}</Badge>}
        description={formatDealValue(deal.value, deal.currency)}
        actions={
          <>
            {canEdit && !editing ? <Button variant="secondary" onClick={() => { setBaseline(dealToFields(deal)); setServerErrors({}); setEditing(true); }}><Pencil />Edit deal</Button> : null}
            {canEdit && !closed ? <Button variant="secondary" onClick={() => requestStage("won")} disabled={changeStage.isPending}><Trophy />Mark won</Button> : null}
            {canEdit && !closed ? <Button variant="secondary" onClick={() => requestStage("lost")} disabled={changeStage.isPending}><X />Mark lost</Button> : null}
            {canEdit && closed ? <Button variant="secondary" onClick={() => setReopenRequest({ stage: "new" })}><ArrowUpLeft />Reopen deal</Button> : null}
            {can("deals.delete") ? <Button variant="ghost" onClick={() => setDeleting(true)} aria-label="Delete deal"><Trash2 /></Button> : null}
          </>
        }
      />

      {editing ? (
        <section className="max-w-3xl space-y-4">
          <h2 className="text-section-title text-foreground">Edit deal</h2>
          <DealForm
            key={deal.id}
            initial={initial}
            submitting={save.isPending}
            submitLabel="Save changes"
            serverErrors={serverErrors}
            canAssign={canAssign}
            onSubmit={(fields) => {
              if (closed && OPEN_DEAL_STAGES.some((openStage) => openStage === fields.stage)) {
                setReopenRequest({ stage: fields.stage, fields });
                return;
              }
              saveFields(fields);
            }}
            onCancel={() => { setEditing(false); setBaseline(null); }}
          />
        </section>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="space-y-6">
            <section>
              <h2 className="mb-4 text-section-title text-foreground">Deal details</h2>
              <dl className="grid gap-5 sm:grid-cols-2">
                <DetailItem label="Value" value={formatDealValue(deal.value, deal.currency)} />
                <DetailItem label="Owner" value={owner} />
                <DetailItem label="Expected close date">
                  {deal.expectedCloseDate ? <span className="inline-flex items-center gap-2"><CalendarDays className="size-4 text-muted-foreground" />{formatDate(deal.expectedCloseDate)}</span> : "—"}
                </DetailItem>
                <DetailItem label="Created" value={formatDate(deal.createdAt, true)} />
                <DetailItem label="Last updated" value={formatDate(deal.updatedAt ?? deal.createdAt, true)} />
                <DetailItem label={closed ? "Closed" : "Stage"} value={closed ? formatDate(deal.closedAt, true) : DEAL_STAGE_LABELS[deal.stage]} />
                <DetailItem label="Notes" value={deal.notes} wide />
              </dl>
            </section>
            <section className="border-t border-border pt-5">
              <h2 className="mb-4 text-section-title text-foreground">Stage progression</h2>
              {closed ? <p className="text-sm text-muted-foreground">This deal is closed as {DEAL_STAGE_LABELS[deal.stage].toLowerCase()}.</p> : <StageProgress stage={deal.stage} />}
              {canEdit ? (
                <div className="mt-4 max-w-xs">
                  <label htmlFor="detail-deal-stage" className="mb-1.5 block text-label text-muted-foreground">Change stage</label>
                  <Select value={deal.stage} disabled={changeStage.isPending} onValueChange={(value) => requestStage(value as DealStage)}>
                    <SelectTrigger id="detail-deal-stage"><SelectValue /></SelectTrigger>
                    <SelectContent>{DEAL_STAGES.map((stage) => <SelectItem key={stage} value={stage}>{DEAL_STAGE_LABELS[stage]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              ) : null}
            </section>
            <RecordActivity kind="deal" id={deal.id} />
          </section>

          <aside className="space-y-6 lg:border-l lg:border-border lg:pl-6">
            <section className="space-y-3">
              <h2 className="text-section-title text-foreground">Linked records</h2>
              {deal.contactId ? (
                contactQuery.isError ? <p className="text-sm text-muted-foreground">The linked contact isn't available.</p> : contactQuery.data ? (
                  <Link to="/contacts/$contactId" params={{ contactId: contactQuery.data.id }} className="flex min-w-0 items-start gap-3 rounded-lg border border-border p-3 hover:bg-muted/30">
                    <UserRound className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span className="min-w-0"><span className="block truncate font-medium text-foreground">{contactQuery.data.name}</span><span className="block truncate text-sm text-muted-foreground">{contactQuery.data.email ?? contactQuery.data.phone ?? "Contact"}</span></span>
                  </Link>
                ) : <p className="text-sm text-muted-foreground">Loading contact…</p>
              ) : <p className="text-sm text-muted-foreground">No contact linked.</p>}
              {deal.companyId ? (
                companyQuery.isError ? <p className="text-sm text-muted-foreground">The linked company isn't available.</p> : companyQuery.data ? (
                  <Link to="/companies/$companyId" params={{ companyId: companyQuery.data.id }} className="flex min-w-0 items-start gap-3 rounded-lg border border-border p-3 hover:bg-muted/30">
                    <Building2 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span className="min-w-0"><span className="block truncate font-medium text-foreground">{companyQuery.data.name}</span><span className="block truncate text-sm text-muted-foreground">{companyQuery.data.industry ?? companyQuery.data.website ?? "Company"}</span></span>
                  </Link>
                ) : <p className="text-sm text-muted-foreground">Loading company…</p>
              ) : <p className="text-sm text-muted-foreground">No company linked.</p>}
            </section>
            <section className="space-y-2 border-t border-border pt-5">
              <h2 className="text-section-title text-foreground">Ownership</h2>
              <p className="text-sm text-muted-foreground">{owner}</p>
            </section>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(reopenRequest)}
        onOpenChange={(open) => { if (!open) setReopenRequest(null); }}
        title="Reopen this deal?"
        description={reopenRequest ? `Move this deal to ${DEAL_STAGE_LABELS[reopenRequest.stage]}? The backend will clear its closed status.` : "Reopen this deal?"}
        confirmLabel="Reopen deal"
        onConfirm={() => {
          const request = reopenRequest;
          setReopenRequest(null);
          if (!request) return;
          if (request.fields) saveFields(request.fields);
          else changeStage.mutate(request.stage);
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this deal?"
        description="This permanently removes the deal for everyone in your workspace."
        confirmLabel="Delete deal"
        tone="destructive"
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

function StageProgress({ stage }: { stage: DealStage }) {
  const currentIndex = OPEN_DEAL_STAGES.findIndex((openStage) => openStage === stage);
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {OPEN_DEAL_STAGES.map((item, index) => (
        <li key={item} className="flex items-center gap-2 text-sm">
          <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${index <= currentIndex ? "border-primary bg-primary-soft text-primary-deep" : "border-border bg-card text-muted-foreground"}`} aria-hidden="true">{index + 1}</span>
          <span className={index === currentIndex ? "font-semibold text-foreground" : "text-muted-foreground"}>{DEAL_STAGE_LABELS[item]}</span>
        </li>
      ))}
    </ol>
  );
}