import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — Tracleads" },
      {
        name: "description",
        content: "Request a secure link to reset the password on your Tracleads account.",
      },
      { property: "og:title", content: "Reset your password — Tracleads" },
      {
        property: "og:description",
        content: "Request a secure link to reset the password on your Tracleads account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = z.string().trim().email("Enter a valid work email.").safeParse(email);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Enter a valid email.");
      return;
    }
    setError("");
    setMessage("");
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(result.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (resetError) {
      setError("We couldn't send a reset link. Please try again.");
      return;
    }
    setMessage("If an account exists for that email, a reset link is on its way.");
  }

  return (
    <div>
      <h1 className="text-page-title text-foreground">Reset your password</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Enter your work email and we'll send you a secure reset link.
      </p>

      {error ? <p className="mt-5 text-sm text-destructive" role="alert">{error}</p> : null}
      {message ? <p className="mt-5 text-sm text-success" role="status">{message}</p> : null}
      <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="reset-email">Work email</Label>
          <Input
            id="reset-email"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link to="/auth/login" className="font-medium text-primary hover:text-primary-deep">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
