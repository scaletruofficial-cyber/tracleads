import { Link, createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  return (
    <div>
      <h1 className="text-page-title text-foreground">Create your account</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Start tracking leads and closing more deals.
      </p>

      <form className="mt-8 space-y-4" onSubmit={(event) => event.preventDefault()}>
        <div className="space-y-2">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" placeholder="David Okafor" autoComplete="name" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="signup-email">Work email</Label>
          <Input
            id="signup-email"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="signup-password">Password</Label>
          <Input id="signup-password" type="password" autoComplete="new-password" />
          <p className="text-xs text-muted-foreground">Use at least 8 characters.</p>
        </div>
        <Button type="button" className="w-full" asChild>
          <Link to="/auth/verify-email">Create account</Link>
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
