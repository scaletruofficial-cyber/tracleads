import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { getPendingInvite } from "@/lib/team";

const workspaceSchema = z.object({
  businessName: z.string().trim().min(2, "Enter your business name.").max(120, "Keep the business name under 120 characters."),
  industry: z.string().min(1, "Choose an industry."),
  teamSize: z.string().min(1, "Choose a team size."),
});

export const Route = createFileRoute("/auth/create-workspace")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth/login" });
    const pendingInvite = getPendingInvite();
    if (pendingInvite) throw redirect({ to: "/invite/$token", params: { token: pendingInvite } });
  },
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
  const navigate = useNavigate();
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = workspaceSchema.safeParse({ businessName, industry, teamSize });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Complete the workspace details.");
      return;
    }
    setError("");
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) {
      await navigate({ to: "/auth/login", replace: true });
      return;
    }
    const { error: createError } = await supabase.from("workspaces").insert({
      owner_id: user.id,
      business_name: result.data.businessName,
      industry: result.data.industry,
      team_size: result.data.teamSize,
    });
    setLoading(false);
    if (createError) {
      setError("We couldn't create your workspace. Please try again.");
      return;
    }
    await navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div>
      <p className="text-eyebrow text-primary">Step 2 of 3</p>
      <h1 className="mt-3 text-page-title text-foreground">Create your workspace</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Give your team a clear home for leads, sales and customer relationships.
      </p>

      {error ? <p className="mt-5 text-sm text-destructive" role="alert">{error}</p> : null}
      <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="workspace-name">Workspace name</Label>
          <Input id="workspace-name" placeholder="CVC Real Estate" autoComplete="organization" value={businessName} onChange={(event) => setBusinessName(event.target.value)} />
          <p className="text-xs text-muted-foreground">You can change this later in settings.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="industry">Industry</Label>
          <Select value={industry} onValueChange={setIndustry}>
            <SelectTrigger id="industry"><SelectValue placeholder="Select your industry" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="real-estate">Real estate</SelectItem>
              <SelectItem value="professional-services">Professional services</SelectItem>
              <SelectItem value="technology">Technology</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="team-size">Team size</Label>
          <Select value={teamSize} onValueChange={setTeamSize}>
            <SelectTrigger id="team-size"><SelectValue placeholder="Select your team size" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="just-me">Just me</SelectItem>
              <SelectItem value="2-10">2–10 people</SelectItem>
              <SelectItem value="11-50">11–50 people</SelectItem>
              <SelectItem value="51-plus">51+ people</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Creating workspace…" : "Create workspace"}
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