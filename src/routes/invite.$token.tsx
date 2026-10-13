import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { MailCheck, MailX } from "lucide-react";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth";
import { supabase } from "@/integrations/supabase/client";
import { friendlyTeamError, invitationStatus, roleInfo, setPendingInvite } from "@/lib/team";
import type { WorkspaceRole } from "@/lib/workspace-display";

export const Route = createFileRoute("/invite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Join a workspace — Tracleads" },
      { name: "description", content: "Accept your invitation to join a Tracleads business workspace." },
      { property: "og:title", content: "Join a workspace — Tracleads" },
      { property: "og:description", content: "Accept your invitation to join a Tracleads business workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvitePage,
});

type Invite = {
  workspace_name: string;
  full_name: string;
  email: string;
  role: string;
  message: string | null;
  status: string;
  expires_at: string;
  inviter_name: string;
};

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.rpc("get_invitation", { _token: token }).then(({ data }) => {
      const row = (data as Invite[] | null)?.[0] ?? null;
      setInvite(row);
      if (row && invitationStatus(row.status, row.expires_at) === "pending") setPendingInvite(token);
      else setPendingInvite(null);
    });
  }, [token]);

  async function accept() {
    setBusy(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("accept_invitation", { _token: token });
    setBusy(false);
    if (rpcError) {
      setError(friendlyTeamError(rpcError));
      return;
    }
    setPendingInvite(null);
    await navigate({ to: "/dashboard", replace: true });
  }

  const shell = (content: React.ReactNode) => (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">{content}</div>
    </main>
  );

  if (invite === undefined || authLoading) {
    return shell(<p className="text-center text-body text-muted-foreground">Loading invitation…</p>);
  }

  const status = invite ? invitationStatus(invite.status, invite.expires_at) : "cancelled";
  if (!invite || status !== "pending") {
    const text =
      status === "expired"
        ? "This invitation has expired. Ask the workspace owner to send a new one."
        : status === "accepted"
          ? "This invitation has already been accepted. Sign in to open the workspace."
          : "This invitation is no longer available. It may have been cancelled.";
    return shell(
      <EmptyState
        icon={MailX}
        title="Invitation unavailable"
        description={text}
        action={
          <Button asChild variant="secondary">
            <Link to="/auth/login">Go to sign in</Link>
          </Button>
        }
      />,
    );
  }

  const role = roleInfo(invite.role as WorkspaceRole);
  const signedInAsOther = user && user.email?.toLowerCase() !== invite.email.toLowerCase();

  return shell(
    <div className="rounded-xl border border-border bg-card p-8 shadow-soft">
      <span className="mb-5 flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <MailCheck className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="text-page-title text-foreground">Join {invite.workspace_name}</h1>
      <p className="mt-2 text-body text-muted-foreground">
        {invite.inviter_name || "A workspace owner"} invited <strong className="text-foreground">{invite.email}</strong> to
        join as <strong className="text-foreground">{role.label}</strong>.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{role.summary}</p>
      {invite.message ? (
        <blockquote className="mt-4 rounded-lg border border-border bg-muted px-4 py-3 text-sm text-foreground">
          “{invite.message}”
        </blockquote>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-2">
        {!user ? (
          <>
            <Button asChild>
              <Link to="/auth/signup">Create account</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/auth/login">I already have an account</Link>
            </Button>
            <p className="text-xs text-muted-foreground">Use {invite.email} so we can match your invitation.</p>
          </>
        ) : signedInAsOther ? (
          <>
            <p className="text-sm text-foreground">
              You're signed in as {user.email}. Sign in with {invite.email} to accept.
            </p>
            <Button
              variant="secondary"
              onClick={async () => {
                await supabase.auth.signOut();
                await navigate({ to: "/auth/login" });
              }}
            >
              Switch account
            </Button>
          </>
        ) : (
          <Button onClick={() => void accept()} disabled={busy}>
            {busy ? "Joining…" : "Accept invitation"}
          </Button>
        )}
      </div>
    </div>,
  );
}
