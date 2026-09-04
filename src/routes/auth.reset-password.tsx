import { Link, createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  return (
    <div>
      <h1 className="text-page-title text-foreground">Reset your password</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Enter your work email and we'll send you a secure reset link.
      </p>

      <form className="mt-8 space-y-4" onSubmit={(event) => event.preventDefault()}>
        <div className="space-y-2">
          <Label htmlFor="reset-email">Work email</Label>
          <Input
            id="reset-email"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
          />
        </div>
        <Button type="submit" className="w-full">
          Send reset link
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
