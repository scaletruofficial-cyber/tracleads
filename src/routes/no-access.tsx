import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ShieldOff } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth";

export const Route = createFileRoute("/no-access")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Access paused — Tracleads" },
      { name: "description", content: "Your access to this Tracleads workspace has been paused." },
      { property: "og:title", content: "Access paused — Tracleads" },
      { property: "og:description", content: "Your access to this Tracleads workspace has been paused." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NoAccessPage,
});

function NoAccessPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <EmptyState
        className="max-w-md"
        icon={ShieldOff}
        title="Your access has been paused"
        description="A workspace owner deactivated your account in this workspace. Contact them if you think this is a mistake."
        action={
          <Button
            variant="secondary"
            onClick={async () => {
              await signOut();
              await navigate({ to: "/auth/login" });
            }}
          >
            Sign out
          </Button>
        }
      />
    </main>
  );
}
