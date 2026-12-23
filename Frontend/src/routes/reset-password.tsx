import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { TokenPageShell, tokenHead } from "@/components/app/token-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage, fieldErrors } from "@/lib/api";

export const Route = createFileRoute("/reset-password")({
  validateSearch: z.object({ token: z.string().optional().catch(undefined) }),
  head: () => tokenHead("Choose a new password", "Set a new password for your Tracleads account."),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <TokenPageShell title="This link isn't valid" description="Request a new password reset link.">
        <Button asChild className="w-full"><Link to="/auth/reset-password">Request a new link</Link></Button>
      </TokenPageShell>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 10 || password.length > 72) return setError("Use 10 to 72 characters.");
    if (password !== confirm) return setError("The passwords don't match.");
    setError("");
    setLoading(true);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, password }, auth: false });
      toast.success("Password updated. Sign in with your new password.");
      await navigate({ to: "/auth/login", replace: true });
    } catch (err) {
      setError(Object.values(fieldErrors(err))[0] ?? errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <TokenPageShell title="Choose a new password" description="Use 10 to 72 characters.">
      {error ? <p className="mb-4 text-sm text-destructive" role="alert">{error}</p> : null}
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm password</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>{loading ? "Saving…" : "Save password"}</Button>
      </form>
    </TokenPageShell>
  );
}
