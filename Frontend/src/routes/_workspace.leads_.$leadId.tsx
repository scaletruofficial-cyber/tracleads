import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, SearchX, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { RecordActivity } from "@/components/activity/record-activity";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { DetailSkeleton } from "@/components/app/skeletons";
import { StatusIndicator } from "@/components/app/status-indicator";
import { LeadForm, type LeadFormValues } from "@/components/leads/lead-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useWorkspace } from "@/contexts/workspace";
import { api, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import {
  formatDate,
  formatMoney,
  LEAD_STATUS_INFO,
  LEAD_STATUSES,
  sourceLabel,
  toLeadBody,
  type Lead,
  type LeadStatus,
} from "@/lib/leads";
import { memberName, useTeamMembers } from "@/lib/team-api";

export const Route = createFileRoute("/_workspace/leads_/$leadId")({
  head: () => ({
    meta: [
      { title: "Lead details — Tracleads" },
      { name: "description", content: "Review a lead, update its status and convert it into a deal." },
      { property: "og:title", content: "Lead details — Tracleads" },
      { property: "og:description", content: "Review a lead, update its status and convert it into a deal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LeadDetailPage,
});

function LeadDetailPage() {
  const { leadId } = Route.useParams();
  const { user, can, loading } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const leadQuery = useQuery({
    queryKey: ["lead", leadId],
    queryFn: () => api<Lead>(`/leads/${leadId}`),
    enabled: !loading && can("leads.view"),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const teamQuery = useTeamMembers(!loading && can("team.view"));
  const members = teamQuery.data ?? [];

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["lead", leadId] }),
      queryClient.invalidateQueries({ queryKey: ["leads"] }),
    ]);
  };

  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Lead>(`/leads/${leadId}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Lead updated");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: () => api(`/leads/${leadId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Lead deleted");
      void navigate({ to: "/leads" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (loading) return <div className="p-6"><DetailSkeleton /></div>;
  if (!can("leads.view")) return <PermissionDenied />;
  if (leadQuery.isError) {
    const notFound = leadQuery.error instanceof ApiError && leadQuery.error.status === 404;
    return (
      <div className="p-6">
        {notFound ? (
          <EmptyState icon={SearchX} title="Lead not found" description="This lead no longer exists or you can't access it." />
        ) : (
          <ErrorState title="We couldn't load this lead" description={errorMessage(leadQuery.error)} onRetry={() => void leadQuery.refetch()} />
        )}
      </div>
    );
  }
  const lead = leadQuery.data;
  if (!lead) return <div className="p-6"><DetailSkeleton /></div>;

  const editable = can("leads.edit");
  const info = LEAD_STATUS_INFO[lead.status] ?? LEAD_STATUS_INFO.new;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={lead.name}
        backTo="/leads"
        backLabel="Back to leads"
        status={<StatusIndicator tone={info.tone} label={info.label} />}
        {...(lead.company ? { description: lead.company } : {})}
        actions={
          <>
            {editable && lead.status !== "converted" && can("deals.edit") ? (
              <Button onClick={() => setConverting(true)}>
                <Sparkles />
                Convert to deal
              </Button>
            ) : null}
            {editable && !editing ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil />
                Edit lead
              </Button>
            ) : null}
            {can("leads.delete") ? (
              <Button variant="ghost" onClick={() => setDeleting(true)} aria-label="Delete lead">
                <Trash2 />
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {editing ? (
            <EditCard lead={lead} onDone={() => setEditing(false)} onSaved={invalidate} />
          ) : (
            <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
              <h2 className="mb-4 text-section-title text-foreground">Details</h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Item label="Email" value={lead.email} />
                <Item label="Phone" value={lead.phone} />
                <Item label="Company" value={lead.company} />
                <Item label="Source" value={sourceLabel(lead.source)} />
                <Item label="Value" value={formatMoney(lead.value)} />
                <Item label="Created" value={formatDate(lead.createdAt, true)} />
                <Item label="Notes" value={lead.notes} wide />
              </dl>
            </section>
          )}
          <RecordActivity kind="lead" id={lead.id} variant="card" />
        </div>

        <aside className="space-y-6">
          <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
            <h2 className="text-section-title text-foreground">Status</h2>
            {editable ? (
              <Select value={lead.status} onValueChange={(v) => patch.mutate({ status: v as LeadStatus })} disabled={patch.isPending}>
                <SelectTrigger aria-label="Lead status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEAD_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}><StatusIndicator tone={LEAD_STATUS_INFO[s].tone} label={LEAD_STATUS_INFO[s].label} /></SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <p className="text-sm text-muted-foreground">{info.hint}</p>
          </section>
          <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
            <h2 className="text-section-title text-foreground">Assigned to</h2>
            {editable && members.length ? (
              <Select value={lead.assignedTo ?? "none"} onValueChange={(v) => patch.mutate({ assignedTo: v === "none" ? null : v })} disabled={patch.isPending}>
                <SelectTrigger aria-label="Assigned to"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {members.filter((m) => m.status === "active").map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-body text-foreground">{memberName(members, lead.assignedTo, user.id)}</p>
            )}
          </section>
        </aside>
      </div>

      <ConvertDialog lead={lead} open={converting} onOpenChange={setConverting} onDone={invalidate} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this lead?"
        description="This permanently removes the lead for everyone in your workspace."
        confirmLabel="Delete lead"
        tone="destructive"
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

function Item({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-body text-foreground">{value || "—"}</dd>
    </div>
  );
}

function EditCard({ lead, onDone, onSaved }: { lead: Lead; onDone: () => void; onSaved: () => Promise<void> }) {
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const initial: LeadFormValues = {
    name: lead.name,
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    company: lead.company ?? "",
    source: lead.source ?? "",
    status: lead.status,
    value: lead.value !== null && lead.value !== undefined ? String(lead.value) : "",
    notes: lead.notes ?? "",
    assignedTo: lead.assignedTo ?? "",
  };
  const mutation = useMutation({
    mutationFn: (v: LeadFormValues) => {
      const next = toLeadBody(v) as Record<string, unknown>;
      const prev = toLeadBody(initial) as Record<string, unknown>;
      const changed = Object.fromEntries(Object.entries(next).filter(([k, val]) => prev[k] !== val));
      return api<Lead>(`/leads/${lead.id}`, { method: "PATCH", body: changed });
    },
    onSuccess: async () => {
      await onSaved();
      toast.success("Lead saved");
      onDone();
    },
    onError: (e) => {
      setServerErrors(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <h2 className="mb-4 text-section-title text-foreground">Edit lead</h2>
      <LeadForm
        initial={initial}
        mode="edit"
        assignees={[]}
        submitting={mutation.isPending}
        submitLabel="Save changes"
        serverErrors={serverErrors}
        onSubmit={(v) => mutation.mutate(v)}
        onCancel={onDone}
      />
    </section>
  );
}

function ConvertDialog({ lead, open, onOpenChange, onDone }: { lead: Lead; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => Promise<void> }) {
  const [withDeal, setWithDeal] = useState(true);
  const [title, setTitle] = useState(lead.company ? `${lead.company} deal` : `${lead.name} deal`);
  const [value, setValue] = useState(lead.value ? String(lead.value) : "");
  const mutation = useMutation({
    mutationFn: () =>
      api(`/leads/${lead.id}/convert`, {
        method: "POST",
        body: withDeal ? { deal: { title: title.trim(), value: Number(value) || 0 } } : {},
      }),
    onSuccess: async () => {
      await onDone();
      toast.success(withDeal ? "Lead converted into a contact and a deal" : "Lead converted into a contact");
      onOpenChange(false);
    },
    onError: (e) => toast.error(e instanceof ApiError && e.code === "ALREADY_CONVERTED" ? "This lead was already converted." : errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convert lead</DialogTitle>
          <DialogDescription>This creates a contact from the lead and marks it as converted.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={withDeal} onChange={(e) => setWithDeal(e.target.checked)} />
            Also create a deal
          </label>
          {withDeal ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="deal-title">Deal title</Label>
                <Input id="deal-title" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="deal-value">Deal value (₦)</Label>
                <Input id="deal-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
              </div>
            </>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || (withDeal && !title.trim())}>
            {mutation.isPending ? "Converting…" : "Convert"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
