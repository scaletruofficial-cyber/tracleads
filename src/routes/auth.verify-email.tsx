import { Link, createFileRoute } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth/verify-email")({
  validateSearch: z.object({ email: z.string().email().optional() }),
  head: () => ({
    meta: [
      { title: "Verify your email — Tracleads" },
      {
        name: "description",
        content: "Confirm your email address to finish setting up your Tracleads account.",
      },
      { property: "og:title", content: "Verify your email — Tracleads" },
      {
        property: "og:description",
        content: "Confirm your email address to finish setting up your Tracleads account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { email: searchEmail } = Route.useSearch();
  const [email, setEmail] = useState(searchEmail ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function resendVerification(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = z.string().trim().email("Enter the email you used to sign up.").safeParse(email);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Enter a valid email.");
      return;
    }
    setError("");
    setMessage("");
    setLoading(true);
    const { error: resendError } = await supabase.auth.resend({ type: "signup", email: result.data });
    setLoading(false);
    if (resendError) {
      setError("We couldn't resend that email. Please wait a moment and try again.");
      return;
    }
    setMessage("A new verification email is on its way.");
  }

  return (
    <div>
      <span className="mb-6 flex size-12 items-center justify-center rounded-xl bg-success-soft text-foreground">
        <MailCheck className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="text-page-title text-foreground">Check your inbox</h1>
      <p className="mt-2 text-body text-muted-foreground">
        We've sent a verification link to your email address. Open it to activate your account.
      </p>

      {error ? <p className="mt-5 text-sm text-destructive" role="alert">{error}</p> : null}
      {message ? <p className="mt-5 text-sm text-success" role="status">{message}</p> : null}
      <form className="mt-8 space-y-3" onSubmit={resendVerification}>
        <div className="space-y-2">
          <Label htmlFor="verification-email">Email address</Label>
          <Input id="verification-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
        </div>
        <Button type="submit" variant="secondary" className="w-full" disabled={loading}>
          {loading ? "Sending…" : "Resend verification email"}
        </Button>
      </form>
      <div className="mt-3 space-y-3">
        <Button className="w-full" asChild>
          <Link to="/auth/login">Continue to sign in</Link>
        </Button>
        <Button variant="tertiary" className="w-full" asChild>
          <Link to="/auth/login">Back to sign in</Link>
        </Button>
      </div>
    </div>
  );
}
