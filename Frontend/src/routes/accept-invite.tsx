import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { TokenPageShell, tokenHead } from "@/components/app/token-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, type AuthSession } from "@/contexts/auth";
import { api, errorMessage, fieldErrors } from "@/lib/api";

export const Route = createFileRoute("/accept-invite")({
  validateSearch: z.object({ token: z.string().optional().catch(undefined) }),
  head: () => tokenHead("Join your team", "Accept your invitation to a Tracleads workspace."),
  component: AcceptInvitePage,
});

function AcceptInvitePage() {
  const { token } = Route.useSearch();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <TokenPageShell title="This invitation link isn't valid" description="Ask your workspace owner to send a new invitation.">
        <Button asChild variant="secondary" className="w-full"><Link to="/auth/login">Go to sign in</Link></Button>
      </TokenPageShell>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next["name"] = "Enter your full name.";
    if (password.length < 10 || password.length > 72) next["password"] = "Use 10 to 72 characters.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setError("");
    setLoading(true);
    try {
      const session = await api<AuthSession>("/auth/accept-invite", { method: "POST", body: { token, name: name.trim(), password }, auth: false });
      signIn(session);
      await navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      const f = fieldErrors(err);
      setErrors(f);
      if (!Object.keys(f).length) setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <TokenPageShell title="Join your team on Tracleads" description="Set your name and a password to accept the invitation.">
      {error ? <p className="mb-4 text-sm text-destructive" role="alert">{error}</p> : null}
      <form className="space-y-4" onSubmit={submit} noValidate>
        <div className="space-y-2">
          <Label htmlFor="invite-name">Full name</Label>
          <Input id="invite-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors["name"])} />
          {errors["name"] ? <p className="text-sm text-destructive">{errors["name"]}</p> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-password">Password</Label>
          <Input id="invite-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(errors["password"])} />
          {errors["password"] ? <p className="text-sm text-destructive">{errors["password"]}</p> : <p className="text-xs text-muted-foreground">Use 10 to 72 characters.</p>}
        </div>
        <Button type="submit" className="w-full" disabled={loading}>{loading ? "Joining…" : "Accept invitation"}</Button>
      </form>
    </TokenPageShell>
  );
}
