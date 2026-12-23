import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, type AuthSession } from "@/contexts/auth";
import { api, ApiError, fieldErrors } from "@/lib/api";

const signupSchema = z.object({
  workspaceName: z.string().trim().min(2, "Enter your business name.").max(120, "Keep the business name under 120 characters."),
  name: z.string().trim().min(2, "Enter your full name.").max(120, "Keep your name under 120 characters."),
  email: z.string().trim().email("Enter a valid work email."),
  password: z.string().min(10, "Use at least 10 characters.").max(72, "Keep your password under 72 characters."),
});

export const Route = createFileRoute("/auth/signup")({
  head: () => ({
    meta: [
      { title: "Create your account — Tracleads" },
      {
        name: "description",
        content: "Create a Tracleads account and set up your business workspace.",
      },
      { property: "og:title", content: "Create your account — Tracleads" },
      {
        property: "og:description",
        content: "Create a Tracleads account and set up your business workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [workspaceName, setWorkspaceName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = signupSchema.safeParse({ workspaceName, name, email, password });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your details and try again.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const session = await api<AuthSession>("/auth/register", { method: "POST", body: result.data, auth: false });
      signIn(session);
      await navigate({ to: "/auth/onboarding" });
    } catch (e) {
      const fields = Object.values(fieldErrors(e));
      setError(fields[0] ?? (e instanceof ApiError ? e.message : "Something went wrong. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-page-title text-foreground">Create your account</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Start tracking leads and closing more deals.
      </p>

      {error ? <p className="mt-5 text-sm text-destructive" role="alert">{error}</p> : null}
      <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="workspace-name">Business name</Label>
          <Input id="workspace-name" placeholder="Okafor Interiors" autoComplete="organization" value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" placeholder="David Okafor" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="signup-email">Work email</Label>
          <Input
            id="signup-email"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="signup-password">Password</Label>
          <Input id="signup-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <p className="text-xs text-muted-foreground">Use 10 to 72 characters.</p>
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link to="/auth/login" className="font-medium text-primary hover:text-primary-deep">
          Sign in
        </Link>
      </p>
    </div>
  );
}
