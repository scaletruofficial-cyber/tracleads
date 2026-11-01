import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Pencil, SearchX } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { DetailSkeleton } from "@/components/app/skeletons";
import { StatusIndicator } from "@/components/app/status-indicator";
import { LeadForm, fromLocalInput, toLocalInput, type LeadFormValues } from "@/components/leads/lead-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/auth";
import { useWorkspace } from "@/contexts/workspace";
import {
  canEditLead,
  canFollowUpLead,
  formatDate,
  friendlyLeadError,
  LEAD_SOURCE_LABEL,
  LEAD_STATUS_INFO,
  LEAD_STATUSES,
  type LeadRow,
  type LeadStatus,
} from "@/lib/leads";
import { addLeadFollowUp, assignLead, getLead, listLeadAssignees, updateLead } from "@/lib/leads.functions";

export const Route = createFileRoute("/_workspace/leads_/$leadId")({
  head: () => ({
    meta: [
      { title: "Lead details — Tracleads" },
      { name: "description", content: "Review a lead, update its status and record follow-ups." },
      { property: "og:title", content: "Lead details — Tracleads" },
      { property: "og:description", content: "Review a lead, update its status and record follow-ups." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LeadDetailPage,
});

function LeadDetailPage() {
  const { leadId } = Route.useParams();
  const { workspace, can, permissionsLoading, loading } = useWorkspace();
  const { user } = useAuth();
  const fetchLead = useServerFn(getLead);
  const fetchAssignees = useServerFn(listLeadAssignees);
  const ready = !loading && !permissionsLoading && workspace.id !== "empty-workspace" && can("leads.view");
  const [editing, setEditing] = useState(false);

  const leadQuery = useQuery({
    queryKey: ["lead", leadId],
    queryFn: () => fetchLead({ data: { leadId } }),
    enabled: ready,
  });
  const assigneesQuery = useQuery({
    queryKey: ["lead-assignees", workspace.id],
    queryFn: () => fetchAssignees({ data: { workspaceId: workspace.id } }),
    enabled: ready,
    staleTime: 60_000,
  });

  if (loading || permissionsLoading) return <div className="p-6"><DetailSkeleton /></div>;
  if (!can("leads.view")) return <PermissionDenied />;
  if (leadQuery.isError)
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <ErrorState title="We couldn't load this lead" description={friendlyLeadError(leadQuery.error)} onRetry={() => void leadQuery.refetch()} />
      </div>
    );
  if (!leadQuery.data) return <div className="p-6"><DetailSkeleton /></div>;

  const { lead, followUps } = leadQuery.data;
  // Leads from another workspace are invisible through RLS, so they look the same as deleted ones.
  if (!lead || lead.workspace_id !== workspace.id)
    return (
      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeader title="Lead not found" backTo="/leads" backLabel="Back to leads" />
        <EmptyState icon={SearchX} title="This lead isn't available" description="It may have been removed, or it belongs to a different workspace." />
      </div>
    );

  const userId = user?.id ?? "";
  const editable = canEditLead(lead, userId, can);
  const followUpAllowed = canFollowUpLead(lead, userId, can);
  const assignees = assigneesQuery.data ?? [];
  const nameOf = (id: string | null) =>
    id ? (assignees.find((a) => a.user_id === id)?.full_name ?? "Former member") : "Unassigned";

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={lead.name}
        backTo="/leads"
        backLabel="Back to leads"
        status={<StatusIndicator tone={LEAD_STATUS_INFO[lead.status].tone} label={LEAD_STATUS_INFO[lead.status].label} />}
        {...(lead.company_name ? { description: lead.company_name } : {})}
        actions={
          editable && !editing ? (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil />
              Edit lead
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {editing ? (
            <EditCard lead={lead} onDone={() => setEditing(false)} />
          ) : (
            <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
              <h2 className="mb-4 text-section-title text-foreground">Details</h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Item label="Email" value={lead.email} />
                <Item label="Phone" value={lead.phone} />
                <Item label="Company" value={lead.company_name} />
                <Item label="Source" value={`${LEAD_SOURCE_LABEL[lead.source]}${lead.source_detail ? ` — ${lead.source_detail}` : ""}`} />
                <Item label="Inquiry" value={lead.inquiry} wide />
                <Item label="Notes" value={lead.notes} wide />
                <Item label="Created" value={formatDate(lead.created_at, true)} />
                <Item label="Last updated" value={formatDate(lead.updated_at, true)} />
              </dl>
            </section>
          )}

          <FollowUpSection leadId={lead.id} allowed={followUpAllowed} nextAt={lead.next_follow_up_at} followUps={followUps} />
        </div>

        <aside className="space-y-6">
          <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
            <h2 className="text-section-title text-foreground">Status</h2>
            {editable ? <StatusControl lead={lead} /> : <p className="text-body text-muted-foreground">{LEAD_STATUS_INFO[lead.status].hint}</p>}
          </section>
          <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
            <h2 className="text-section-title text-foreground">Assigned to</h2>
            {can("leads.assign") ? (
              <AssignControl lead={lead} assignees={assignees.filter((a) => a.status === "active")} />
            ) : (
              <p className="text-body text-foreground">{nameOf(lead.assigned_to)}</p>
            )}
            <p className="text-sm text-muted-foreground">Added by {nameOf(lead.created_by)}</p>
          </section>
        </aside>
      </div>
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

function useLeadInvalidate(leadId: string) {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["lead", leadId] }),
      queryClient.invalidateQueries({ queryKey: ["leads"] }),
    ]);
  };
}

function EditCard({ lead, onDone }: { lead: LeadRow; onDone: () => void }) {
  const update = useServerFn(updateLead);
  const invalidate = useLeadInvalidate(lead.id);
  const initial: LeadFormValues = {
    name: lead.name,
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    company_name: lead.company_name ?? "",
    inquiry: lead.inquiry ?? "",
    notes: lead.notes ?? "",
    status: lead.status,
    source: lead.source,
    source_detail: lead.source_detail ?? "",
    next_follow_up_at: toLocalInput(lead.next_follow_up_at),
    assigned_to: lead.assigned_to ?? "",
    follow_up_note: "",
  };
  const mutation = useMutation({
    mutationFn: (v: LeadFormValues) => {
      // Send only fields that changed so concurrent edits to other fields aren't overwritten.
      const next: Record<string, string | null> = {
        name: v.name.trim(),
        email: v.email.trim(),
        phone: v.phone.trim(),
        company_name: v.company_name.trim(),
        inquiry: v.inquiry.trim(),
        notes: v.notes.trim(),
        status: v.status,
        source: v.source,
        source_detail: v.source_detail.trim(),
        next_follow_up_at: fromLocalInput(v.next_follow_up_at),
      };
      const prev: Record<string, string | null> = {
        ...initial,
        next_follow_up_at: lead.next_follow_up_at,
      };
      const changes = Object.fromEntries(Object.entries(next).filter(([k, val]) => (prev[k] ?? "") !== (val ?? "")));
      return update({ data: { leadId: lead.id, changes } });
    },
    onSuccess: async () => {
      await invalidate();
      toast.success("Lead saved");
      onDone();
    },
    onError: (err) => toast.error(friendlyLeadError(err)),
  });
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <h2 className="mb-4 text-section-title text-foreground">Edit lead</h2>
      <LeadForm
        initial={initial}
        mode="edit"
        canAssign={false}
        assignees={[]}
        submitting={mutation.isPending}
        submitLabel="Save changes"
        onSubmit={(v) => mutation.mutate(v)}
        onCancel={onDone}
      />
    </section>
  );
}

function StatusControl({ lead }: { lead: LeadRow }) {
  const update = useServerFn(updateLead);
  const invalidate = useLeadInvalidate(lead.id);
  const mutation = useMutation({
    mutationFn: (status: LeadStatus) => update({ data: { leadId: lead.id, changes: { status } } }),
    onSuccess: async (_d, status) => {
      await invalidate();
      toast.success(`Status changed to ${LEAD_STATUS_INFO[status].label}`);
    },
    onError: (err) => toast.error(friendlyLeadError(err)),
  });
  return (
    <div className="space-y-2">
      <Label htmlFor="lead-status-quick" className="sr-only">Lead status</Label>
      <Select value={lead.status} onValueChange={(v) => mutation.mutate(v as LeadStatus)} disabled={mutation.isPending}>
        <SelectTrigger id="lead-status-quick">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LEAD_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              <StatusIndicator tone={LEAD_STATUS_INFO[s].tone} label={LEAD_STATUS_INFO[s].label} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-sm text-muted-foreground">{LEAD_STATUS_INFO[lead.status].hint}</p>
    </div>
  );
}

function AssignControl({ lead, assignees }: { lead: LeadRow; assignees: { user_id: string; full_name: string }[] }) {
  const assign = useServerFn(assignLead);
  const invalidate = useLeadInvalidate(lead.id);
  const mutation = useMutation({
    mutationFn: (assignedTo: string | null) => assign({ data: { leadId: lead.id, assignedTo } }),
    onSuccess: async () => {
      await invalidate();
      toast.success("Assignment updated");
    },
    onError: (err) => toast.error(friendlyLeadError(err)),
  });
  return (
    <Select value={lead.assigned_to ?? "none"} onValueChange={(v) => mutation.mutate(v === "none" ? null : v)} disabled={mutation.isPending}>
      <SelectTrigger aria-label="Assign lead to">
        <SelectValue placeholder="Unassigned" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Unassigned</SelectItem>
        {assignees.map((a) => (
          <SelectItem key={a.user_id} value={a.user_id}>
            {a.full_name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function FollowUpSection({
  leadId,
  allowed,
  nextAt,
  followUps,
}: {
  leadId: string;
  allowed: boolean;
  nextAt: string | null;
  followUps: { id: string; note: string; next_follow_up_at: string | null; created_by_name: string; created_at: string }[];
}) {
  const add = useServerFn(addLeadFollowUp);
  const invalidate = useLeadInvalidate(leadId);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => add({ data: { leadId, note: note.trim(), next_follow_up_at: fromLocalInput(when) } }),
    onSuccess: async () => {
      await invalidate();
      setNote("");
      setWhen("");
      toast.success("Follow-up recorded");
    },
    onError: (err) => toast.error(friendlyLeadError(err)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!note.trim()) return setError("Write a short note.");
    if (note.length > 1000) return setError("Notes must be 1000 characters or fewer.");
    if (when && !fromLocalInput(when)) return setError("Enter a valid date and time.");
    setError("");
    mutation.mutate();
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-section-title text-foreground">Follow-up</h2>
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarClock className="size-4" />
          Next: {formatDate(nextAt, true)}
        </span>
      </div>

      {allowed ? (
        <form onSubmit={submit} noValidate className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="fu-note">Note <span className="text-destructive">*</span></Label>
            <Textarea
              id="fu-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Called, left a voicemail. Will try again Thursday."
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? "fu-error" : undefined}
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="fu-when">Next follow-up <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="fu-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Record follow-up"}
            </Button>
          </div>
          {error ? <p id="fu-error" role="alert" className="text-sm text-destructive">{error}</p> : null}
        </form>
      ) : null}

      {followUps.length ? (
        <ul className="divide-y divide-border">
          {followUps.map((f) => (
            <li key={f.id} className="py-3">
              <p className="whitespace-pre-wrap break-words text-body text-foreground">{f.note}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {f.created_by_name || "A teammate"} · {formatDate(f.created_at, true)}
                {f.next_follow_up_at ? ` · Next: ${formatDate(f.next_follow_up_at, true)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No follow-ups recorded yet.</p>
      )}
    </section>
  );
}
