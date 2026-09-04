import { Link, createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth/login")({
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
  return (
    <div>
      <h1 className="text-page-title text-foreground">Welcome back</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Sign in to continue to your workspace.
      </p>

      <form
        className="mt-8 space-y-4"
        onSubmit={(event) => event.preventDefault()}
        aria-describedby="login-note"
      >
        <div className="space-y-2">
          <Label htmlFor="email">Work email</Label>
          <Input id="email" type="email" placeholder="you@company.com" autoComplete="email" />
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
          <Input id="password" type="password" autoComplete="current-password" />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="remember" />
          <Label htmlFor="remember" className="font-normal text-muted-foreground">
            Keep me signed in
          </Label>
        </div>
        <Button type="submit" className="w-full">
          Sign in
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
