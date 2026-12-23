import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, MailPlus, Users, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CopyLink } from "@/components/app/copy-link";
import { EmptyState } from "@/components/app/empty-state";
import { ErrorState } from "@/components/app/error-state";
import { PageHeader } from "@/components/app/page-header";
import { PermissionDenied } from "@/components/app/permission-denied";
import { TableSkeleton } from "@/components/app/skeletons";
import { StatusIndicator } from "@/components/app/status-indicator";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useWorkspace } from "@/contexts/workspace";
import { api, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import { formatDate, type TeamMember } from "@/lib/leads";
import { INVITABLE_ROLES, roleLabel, type Role } from "@/lib/roles";
import { useTeamMembers } from "@/lib/team-api";

const DESCRIPTION = "Invite teammates and manage their roles inside your Tracleads workspace.";

export const Route = createFileRoute("/_workspace/team")({
  head: () => ({
    meta: [
      { title: "Team — Tracleads" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Team — Tracleads" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

type Invite = { id: string; email: string; role: Role; expiresAt: string; createdAt: string };

function teamError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "EMAIL_IN_USE") return "That person already has a Tracleads account.";
    if (e.code === "CANNOT_MODIFY_SELF") return "You can't change your own role or status.";
    if (e.code === "PROTECTED_USER") return "The workspace owner can't be changed.";
  }
  return errorMessage(e);
}

function TeamPage() {
  const { user, can, loading } = useWorkspace();
  const manage = can("team.manage");
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [linkFor, setLinkFor] = useState<{ email: string; link: string } | null>(null);
  const members = useTeamMembers(!loading && can("team.view"));
  const invites = useQuery({
    queryKey: ["team-invites"],
    queryFn: () => api<Invite[]>("/team/invites"),
    enabled: !loading && manage,
  });

  const updateMember = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { role?: Role; status?: "active" | "disabled" } }) =>
      api(`/team/members/${id}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["team"] });
      toast.success("Team member updated");
    },
    onError: (e) => toast.error(teamError(e)),
  });
  const getLink = useMutation({
    mutationFn: (i: Invite) => api<{ inviteLink: string }>(`/team/invites/${i.id}/link`, { method: "POST" }).then((r) => ({ email: i.email, link: r.inviteLink })),
    onSuccess: (r) => setLinkFor(r),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const cancelInvite = useMutation({
    mutationFn: (id: string) => api(`/team/invites/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["team-invites"] });
      toast.success("Invitation cancelled");
    },
    onError: (e) => toast.error(teamError(e)),
  });

  if (loading) return <div className="p-6"><TableSkeleton rows={4} columns={4} /></div>;
  if (!can("team.view")) return <PermissionDenied />;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Team"
        description={DESCRIPTION}
        actions={manage ? <Button onClick={() => setInviteOpen(true)}><MailPlus />Invite teammate</Button> : null}
      />

      {members.isError ? (
        <ErrorState title="We couldn't load your team" description={errorMessage(members.error)} onRetry={() => void members.refetch()} />
      ) : !members.data ? (
        <TableSkeleton rows={4} columns={4} />
      ) : members.data.length === 0 ? (
        <EmptyState icon={Users} title="No teammates yet" description="Invite someone to start working together." />
      ) : (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <ul className="divide-y divide-border">
            {members.data.map((m) => (
              <MemberRow key={m.id} member={m} isSelf={m.id === user.id} manage={manage} pending={updateMember.isPending} onChange={(body) => updateMember.mutate({ id: m.id, body })} />
            ))}
          </ul>
        </section>
      )}

      {manage && invites.data && invites.data.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-section-title text-foreground">Pending invitations</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-soft">
            {invites.data.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{i.email}</p>
                  <p className="text-sm text-muted-foreground">{roleLabel(i.role)} · Expires {formatDate(i.expiresAt)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => getLink.mutate(i)} disabled={getLink.isPending}>
                    <Link2 />
                    Copy link
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => cancelInvite.mutate(i.id)} disabled={cancelInvite.isPending}>
                    <X />
                    Cancel
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {manage ? <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} onCreated={setLinkFor} /> : null}
      <Dialog open={linkFor !== null} onOpenChange={(o) => !o && setLinkFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invitation link</DialogTitle>
            <DialogDescription>Send this link to {linkFor?.email}. It works once and expires in 7 days. Copying it again creates a new link and replaces this one.</DialogDescription>
          </DialogHeader>
          {linkFor ? <CopyLink link={linkFor.link} label="Invitation link" /> : null}
          <DialogFooter>
            <Button type="button" onClick={() => setLinkFor(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MemberRow({ member, isSelf, manage, pending, onChange }: { member: TeamMember; isSelf: boolean; manage: boolean; pending: boolean; onChange: (b: { role?: Role; status?: "active" | "disabled" }) => void }) {
  const active = member.status === "active";
  const editable = manage && !isSelf;
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground">{member.name}{isSelf ? " (you)" : ""}</p>
        <p className="truncate text-sm text-muted-foreground">{member.email}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <StatusIndicator tone={active ? "success" : "neutral"} label={active ? "Active" : "Disabled"} />
        {editable ? (
          <>
            <Select value={member.role} onValueChange={(v) => onChange({ role: v as Role })} disabled={pending}>
              <SelectTrigger className="w-[200px]" aria-label={`Role for ${member.name}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {INVITABLE_ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="secondary" size="sm" disabled={pending} onClick={() => onChange({ status: active ? "disabled" : "active" })}>
              {active ? "Disable" : "Enable"}
            </Button>
          </>
        ) : (
          <span className="text-sm text-muted-foreground">{roleLabel(member.role)}</span>
        )}
      </div>
    </li>
  );
}

function InviteDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (v: { email: string; link: string }) => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("sales_agent");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => api<{ emailSent: boolean; inviteLink: string }>("/team/invites", { method: "POST", body: { email: email.trim(), role } }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ["team-invites"] });
      toast.success(res.emailSent ? `Invitation emailed to ${email.trim()}` : "Invitation created. Copy the link to share it.");
      onCreated({ email: email.trim(), link: res.inviteLink });
      setEmail("");
      onOpenChange(false);
    },
    onError: (e) => setError(fieldErrors(e)["email"] ?? teamError(e)),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    setError("");
    mutation.mutate();
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Invite a teammate</DialogTitle>
            <DialogDescription>Creates a link for them to join your workspace. You'll be able to copy it next.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">Email</Label>
            <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(error)} />
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invite-role">Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger id="invite-role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {INVITABLE_ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">{INVITABLE_ROLES.find((r) => r.value === role)?.summary}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Creating…" : "Create invitation"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
