import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, MoreHorizontal, UserPlus, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { PermissionDenied } from "@/components/app/permission-denied";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/contexts/workspace";
import { supabase } from "@/integrations/supabase/client";
import { inviteMemberWithEmail, resendInvitationWithEmail } from "@/lib/invite.functions";
import {
  ASSIGNABLE_ROLES,
  friendlyTeamError,
  invitationStatus,
  roleInfo,
  type InvitationDisplayStatus,
} from "@/lib/team";
import { cn } from "@/lib/utils";
import type { WorkspaceRole } from "@/lib/workspace-display";

export const Route = createFileRoute("/_workspace/team")({
  head: () => ({
    meta: [
      { title: "Team — Tracleads" },
      { name: "description", content: "Invite teammates and manage their roles inside your Tracleads workspace." },
      { property: "og:title", content: "Team — Tracleads" },
      { property: "og:description", content: "Invite teammates and manage their roles inside your Tracleads workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

type Row = {
  kind: "member" | "invite";
  id: string;
  userId?: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  status: "active" | "inactive" | InvitationDisplayStatus;
  date: string;
  token?: string;
};

const STATUS_LABEL: Record<Row["status"], string> = {
  active: "Active",
  inactive: "Inactive",
  pending: "Pending",
  expired: "Expired",
  accepted: "Accepted",
  cancelled: "Cancelled",
};

function inviteLink(token: string) {
  return `${window.location.origin}/invite/${token}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function TeamPage() {
  const { workspace, user, can, permissionsLoading } = useWorkspace();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selected, setSelected] = useState<Row | null>(null);
  const manage = can("team.manage");
  const resendInvite = useServerFn(resendInvitationWithEmail);

  async function resend(invitationId: string) {
    try {
      const { emailSent } = await resendInvite({ data: { invitationId } });
      toast.success(
        emailSent
          ? "Invitation renewed for 7 days and emailed again."
          : "Invitation renewed for 7 days. The email couldn't be sent — copy the invite link instead.",
      );
      await load();
    } catch (err) {
      toast.error(friendlyTeamError({ message: err instanceof Error ? err.message : "" }));
    }
  }

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      supabase
        .from("workspace_members")
        .select("id, user_id, full_name, email, role, status, joined_at")
        .eq("workspace_id", workspace.id)
        .order("joined_at"),
      supabase
        .from("workspace_invitations")
        .select("id, full_name, email, role, status, expires_at, created_at, token")
        .eq("workspace_id", workspace.id)
        .eq("status", "pending")
        .order("created_at"),
    ]);
    if (m.error || i.error) {
      setLoadError("We couldn't load your team. Check your connection and try again.");
      setRows([]);
      return;
    }
    setLoadError("");
    setRows([
      ...(m.data ?? []).map<Row>((r) => ({
        kind: "member",
        id: r.id,
        userId: r.user_id,
        name: r.full_name || r.email,
        email: r.email,
        role: r.role as WorkspaceRole,
        status: r.status as "active" | "inactive",
        date: r.joined_at,
      })),
      ...(i.data ?? []).map<Row>((r) => ({
        kind: "invite",
        id: r.id,
        name: r.full_name,
        email: r.email,
        role: r.role as WorkspaceRole,
        status: invitationStatus(r.status, r.expires_at),
        date: r.created_at,
        token: r.token,
      })),
    ]);
  }, [workspace.id]);

  useEffect(() => {
    if (can("team.view")) void load();
  }, [load, can]);

  if (permissionsLoading) return <div className="p-8 text-body text-muted-foreground">Loading team…</div>;
  if (!can("team.view")) return <PermissionDenied />;

  const others = rows?.filter((r) => r.userId !== user.id) ?? [];

  async function run(fn: () => PromiseLike<{ error: { message?: string } | null }>, success: string) {
    const { error } = await fn();
    if (error) {
      toast.error(friendlyTeamError(error));
      return false;
    }
    toast.success(success);
    setSelected(null);
    await load();
    return true;
  }

  const actions = (row: Row) => {
    const isSelf = row.userId === user.id;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="tertiary" size="icon-sm" aria-label={`Actions for ${row.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setSelected(row)}>View details</DropdownMenuItem>
          {manage && row.kind === "invite" ? (
            <>
              <DropdownMenuItem
                onSelect={() => {
                  void navigator.clipboard.writeText(inviteLink(row.token!));
                  toast.success("Invite link copied.");
                }}
              >
                Copy invite link
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void resend(row.id)}>Resend invitation</DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive"
                onSelect={() =>
                  void run(() => supabase.rpc("cancel_invitation", { _invitation_id: row.id }), "Invitation cancelled.")
                }
              >
                Cancel invitation
              </DropdownMenuItem>
            </>
          ) : null}
          {manage && row.kind === "member" && !isSelf ? (
            <DropdownMenuItem onSelect={() => setSelected(row)}>Change role or access</DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-page-title text-foreground">Team</h1>
          <p className="mt-1 text-body text-muted-foreground">Manage the people who work in your workspace.</p>
        </div>
        {manage ? (
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus />
            Invite Member
          </Button>
        ) : null}
      </div>

      {loadError ? (
        <p role="alert" className="mb-4 rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-foreground">
          {loadError}
        </p>
      ) : null}

      {rows === null ? (
        <p className="text-body text-muted-foreground">Loading team…</p>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-soft md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Member</th>
                  <th scope="col" className="px-4 py-3 font-medium">Role</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Joined / invited</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.kind + row.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {row.name}
                        {row.userId === user.id ? <span className="ml-1 text-muted-foreground">(you)</span> : null}
                      </div>
                      <div className="text-xs text-muted-foreground">{row.email}</div>
                    </td>
                    <td className="px-4 py-3 text-foreground">{roleInfo(row.role).label}</td>
                    <td className="px-4 py-3"><StatusPill status={row.status} /></td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(row.date)}</td>
                    <td className="px-4 py-3 text-right">{actions(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {rows.map((row) => (
              <li key={row.kind + row.id} className="rounded-xl border border-border bg-card p-4 shadow-soft">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {row.name}
                      {row.userId === user.id ? <span className="ml-1 text-muted-foreground">(you)</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                  </div>
                  {actions(row)}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-foreground">{roleInfo(row.role).label}</span>
                  <StatusPill status={row.status} />
                  <span className="text-xs text-muted-foreground">{formatDate(row.date)}</span>
                </div>
              </li>
            ))}
          </ul>

          {others.length === 0 ? (
            <EmptyState
              className="mt-6"
              icon={Users}
              title="Build your team"
              description="Invite the people who help you manage customers and grow the business."
              action={
                manage ? (
                  <Button onClick={() => setInviteOpen(true)}>
                    <UserPlus />
                    Invite Member
                  </Button>
                ) : undefined
              }
            />
          ) : null}
        </>
      )}

      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} workspaceId={workspace.id} onDone={load} />
      <MemberSheet
        row={selected}
        workspaceName={workspace.name}
        canManage={manage && selected?.kind === "member" && selected.userId !== user.id}
        onClose={() => setSelected(null)}
        run={run}
      />
    </div>
  );
}

function StatusPill({ status }: { status: Row["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        status === "active" && "bg-primary-soft text-primary-deep",
        status === "pending" && "bg-warning-soft text-foreground",
        (status === "inactive" || status === "expired" || status === "cancelled") && "bg-muted text-muted-foreground",
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function RoleSelect({ value, onChange, id }: { value: WorkspaceRole; onChange: (v: WorkspaceRole) => void; id: string }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as WorkspaceRole)}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ASSIGNABLE_ROLES.map((r) => (
          <SelectItem key={r.value} value={r.value}>
            <span className="flex flex-col">
              <span>{r.label}</span>
              <span className="text-xs text-muted-foreground">{r.description}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  workspaceId,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  workspaceId: string;
  onDone: () => Promise<void>;
}) {
  const [step, setStep] = useState<"form" | "review" | "sent">("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkspaceRole>("sales_agent");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const inviteMember = useServerFn(inviteMemberWithEmail);

  useEffect(() => {
    if (open) {
      setStep("form");
      setName("");
      setEmail("");
      setRole("sales_agent");
      setMessage("");
      setError("");
      setEmailSent(false);
    }
  }, [open]);

  function review(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Enter the person's full name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter a valid email address.");
    setError("");
    setStep("review");
  }

  async function send() {
    setBusy(true);
    try {
      const result = await inviteMember({
        data: {
          workspaceId,
          email: email.trim(),
          fullName: name.trim(),
          role,
          message: message.trim() || undefined,
        },
      });
      setToken(result.token);
      setEmailSent(result.emailSent);
      setStep("sent");
      await onDone();
    } catch (err) {
      setError(friendlyTeamError({ message: err instanceof Error ? err.message : "" }));
      setStep("form");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {step === "form" ? (
          <form onSubmit={review} noValidate>
            <DialogHeader>
              <DialogTitle>Invite Member</DialogTitle>
              <DialogDescription>They'll join this workspace with the role you choose.</DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-name">Full name</Label>
                <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Role</Label>
                <RoleSelect id="invite-role" value={role} onChange={setRole} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-message">Personal message (optional)</Label>
                <Textarea id="invite-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3} />
              </div>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit">Review</Button>
            </DialogFooter>
          </form>
        ) : step === "review" ? (
          <>
            <DialogHeader>
              <DialogTitle>Review invitation</DialogTitle>
              <DialogDescription>Check the details before sending.</DialogDescription>
            </DialogHeader>
            <dl className="mt-2 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Name</dt><dd className="text-foreground">{name}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Email</dt><dd className="text-foreground">{email}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Role</dt><dd className="text-foreground">{roleInfo(role).label}</dd></div>
            </dl>
            <p className="text-sm text-muted-foreground">{roleInfo(role).summary}</p>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setStep("form")}>Back</Button>
              <Button onClick={() => void send()} disabled={busy}>{busy ? "Sending…" : "Send Invitation"}</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Invitation ready</DialogTitle>
              <DialogDescription>
                {emailSent
                  ? `We've emailed the invitation to ${email}. You can also share the link directly — it works for 7 days.`
                  : `We couldn't send the email just yet, so share this link with ${name} instead. It works for 7 days and only for ${email}.`}
              </DialogDescription>
            </DialogHeader>
            <div className="flex gap-2">
              <Input readOnly value={inviteLink(token)} aria-label="Invite link" />
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteLink(token));
                  toast.success("Invite link copied.");
                }}
              >
                <Copy />
                Copy
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MemberSheet({
  row,
  workspaceName,
  canManage,
  onClose,
  run,
}: {
  row: Row | null;
  workspaceName: string;
  canManage: boolean;
  onClose: () => void;
  run: (fn: () => PromiseLike<{ error: { message?: string } | null }>, success: string) => Promise<boolean>;
}) {
  const [role, setRole] = useState<WorkspaceRole>("viewer");
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (row) setRole(row.role);
  }, [row]);

  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {row ? (
          <>
            <SheetHeader>
              <SheetTitle>{row.name}</SheetTitle>
              <SheetDescription>{row.email}</SheetDescription>
            </SheetHeader>
            <dl className="mt-6 space-y-3 px-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Role</dt><dd className="text-foreground">{roleInfo(row.role).label}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Status</dt><dd><StatusPill status={row.status} /></dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">{row.kind === "invite" ? "Invited" : "Joined"}</dt><dd className="text-foreground">{formatDate(row.date)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Workspace</dt><dd className="text-foreground">{workspaceName}</dd></div>
              <div>
                <dt className="text-muted-foreground">Access summary</dt>
                <dd className="mt-1 text-foreground">{roleInfo(row.role).summary}</dd>
              </div>
            </dl>

            {canManage ? (
              <div className="mt-8 space-y-6 px-4 pb-6">
                <div className="space-y-2">
                  <Label htmlFor="member-role">Change role</Label>
                  <RoleSelect id="member-role" value={role} onChange={setRole} />
                  <p className="text-xs text-muted-foreground">Changing the role changes what {row.name} can see and do.</p>
                  <Button
                    disabled={role === row.role}
                    onClick={() =>
                      void run(() => supabase.rpc("change_member_role", { _member_id: row.id, _role: role }), "Role updated.")
                    }
                  >
                    Save role
                  </Button>
                </div>
                <div className="border-t border-border pt-6">
                  {row.status === "active" ? (
                    <Button variant="secondary" className="text-destructive" onClick={() => setConfirmOpen(true)}>
                      Deactivate member
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void run(() => supabase.rpc("set_member_status", { _member_id: row.id, _status: "active" }), "Member reactivated.")
                      }
                    >
                      Reactivate member
                    </Button>
                  )}
                </div>
                <ConfirmDialog
                  open={confirmOpen}
                  onOpenChange={setConfirmOpen}
                  title="Deactivate this member?"
                  description="They will no longer be able to access this workspace. Their history stays in place."
                  confirmLabel="Deactivate"
                  tone="destructive"
                  onConfirm={() =>
                    void run(() => supabase.rpc("set_member_status", { _member_id: row.id, _status: "inactive" }), "Member deactivated.")
                  }
                />
              </div>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
