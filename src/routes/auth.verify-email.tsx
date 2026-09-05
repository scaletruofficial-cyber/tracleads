import { Link, createFileRoute } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/auth/verify-email")({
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
  return (
    <div>
      <span className="mb-6 flex size-12 items-center justify-center rounded-xl bg-success-soft text-foreground">
        <MailCheck className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="text-page-title text-foreground">Check your inbox</h1>
      <p className="mt-2 text-body text-muted-foreground">
        We've sent a verification link to your email address. Open it to activate your account.
      </p>

      <div className="mt-8 space-y-3">
        <Button variant="secondary" className="w-full">
          Resend verification email
        </Button>
        <Button className="w-full" asChild>
          <Link to="/auth/create-workspace">Continue to workspace setup</Link>
        </Button>
        <Button variant="tertiary" className="w-full" asChild>
          <Link to="/auth/login">Back to sign in</Link>
        </Button>
      </div>
    </div>
  );
}
