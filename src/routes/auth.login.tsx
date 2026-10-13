import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/auth";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid work email."),
  password: z.string().min(1, "Enter your password."),
});

export const Route = createFileRoute("/auth/login")({
  validateSearch: z.object({ reason: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Sign in — Tracleads" },
      { name: "description", content: "Sign in to your Tracleads workspace." },
      { property: "og:title", content: "Sign in — Tracleads" },
      { property: "og:description", content: "Sign in to your Tracleads workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { reason } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const alreadySignedIn = !authLoading && Boolean(user);

  useEffect(() => {
    if (alreadySignedIn) void navigate({ to: "/dashboard", replace: true });
  }, [alreadySignedIn, navigate]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your details and try again.");
      return;
    }

    setError("");
    setLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword(result.data);
    setLoading(false);
    if (signInError) {
      setError(signInError.message.toLowerCase().includes("email not confirmed")
        ? "Please confirm your email before signing in."
        : "We couldn't sign you in. Check your email and password.");
      return;
    }
    await navigate({ to: "/dashboard", replace: true });
  }

  async function handleGoogleSignIn() {
    setError("");
    setLoading(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    setLoading(false);
    if (result.error) {
      setError("We couldn't start Google sign-in. Please try again.");
      return;
    }
    if (!result.redirected) {
      await navigate({ to: "/dashboard", replace: true });
    }
  }

  return (
    <div>
      <h1 className="text-page-title text-foreground">Welcome back</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Sign in to continue to your workspace.
      </p>

      {reason === "expired" ? (
        <div className="mt-5 rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-foreground" role="status">
          Your session expired. Sign in again to continue.
        </div>
      ) : null}
      {error ? <p className="mt-5 text-sm text-destructive" role="alert">{error}</p> : null}

      <Button type="button" variant="secondary" className="mt-8 w-full" onClick={() => void handleGoogleSignIn()} disabled={loading}>
        Continue with Google
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        <span>or use your email</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <form
        className="space-y-4"
        onSubmit={handleSubmit}
        aria-describedby="login-note"
      >
        <div className="space-y-2">
          <Label htmlFor="email">Work email</Label>
          <Input id="email" type="email" placeholder="you@company.com" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              to="/auth/reset-password"
              className="text-label text-primary transition-colors hover:text-primary-deep"
            >
              Forgot password?
            </Link>
          </div>
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="remember" />
          <Label htmlFor="remember" className="font-normal text-muted-foreground">
            Keep me signed in
          </Label>
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        New to Tracleads?{" "}
        <Link to="/auth/signup" className="font-medium text-primary hover:text-primary-deep">
          Create an account
        </Link>
      </p>
    </div>
  );
}
