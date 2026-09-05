import { Link, createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth/create-workspace")({
  head: () => ({
    meta: [
      { title: "Create your workspace — Tracleads" },
      {
        name: "description",
        content: "Choose a workspace name to continue setting up your Tracleads account.",
      },
      { property: "og:title", content: "Create your workspace — Tracleads" },
      {
        property: "og:description",
        content: "Choose a workspace name to continue setting up your Tracleads account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CreateWorkspacePage,
});

function CreateWorkspacePage() {
  return (
    <div>
      <p className="text-eyebrow text-primary">Step 2 of 3</p>
      <h1 className="mt-3 text-page-title text-foreground">Create your workspace</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Give your team a clear home for leads, sales and customer relationships.
      </p>

      <form className="mt-8 space-y-4" onSubmit={(event) => event.preventDefault()}>
        <div className="space-y-2">
          <Label htmlFor="workspace-name">Workspace name</Label>
          <Input id="workspace-name" placeholder="CVC Real Estate" autoComplete="organization" />
          <p className="text-xs text-muted-foreground">You can change this later in settings.</p>
        </div>
        <Button type="button" className="w-full" asChild>
          <Link to="/auth/onboarding">Continue</Link>
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Already have a workspace?{" "}
        <Link to="/auth/login" className="font-medium text-primary hover:text-primary-deep">
          Sign in
        </Link>
      </p>
    </div>
  );
}