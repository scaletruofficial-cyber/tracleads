import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

const passwordSchema = z.object({
  password: z.string().min(8, "Use at least 8 characters.").max(72, "Keep your password under 72 characters."),
  confirmation: z.string(),
}).refine((values) => values.password === values.confirmation, {
  path: ["confirmation"],
  message: "Passwords do not match.",
});

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Tracleads" },
      { name: "description", content: "Choose a new password for your Tracleads account." },
      { property: "og:title", content: "Choose a new password — Tracleads" },
      { property: "og:description", content: "Choose a new password for your Tracleads account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RecoveryPasswordPage,
});

function RecoveryPasswordPage() {
  const navigate = useNavigate();
  const [isRecovery, setIsRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setIsRecovery(new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery");
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setIsRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = passwordSchema.safeParse({ password, confirmation });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your password and try again.");
      return;
    }
    setError("");
    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: result.data.password });
    setLoading(false);
    if (updateError) {
      setError("That reset link is no longer valid. Request a new one and try again.");
      return;
    }
    await supabase.auth.signOut();
    setMessage("Your password has been updated. You can sign in now.");
    await navigate({ to: "/auth/login", replace: true });
  }

  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="text-page-title text-foreground">Choose a new password</h1>
      <p className="mt-2 text-body text-muted-foreground">
        {isRecovery ? "Create a new password to secure your account." : "Open the reset link from your email to continue."}
      </p>
      {error ? <p className="mt-5 text-sm text-destructive" role="alert">{error}</p> : null}
      {message ? <p className="mt-5 text-sm text-success" role="status">{message}</p> : null}
      {isRecovery ? (
        <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>{loading ? "Updating…" : "Update password"}</Button>
        </form>
      ) : (
        <Button asChild className="mt-8 w-full"><Link to="/auth/reset-password">Request a new link</Link></Button>
      )}
    </div>
  );
}