import { Link } from "@tanstack/react-router";
import { ShieldOff } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export function PermissionDenied() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 lg:px-8">
      <EmptyState
        icon={ShieldOff}
        title="You don't have access to this"
        description="Your current role doesn't have permission to perform this action."
        action={
          <Button asChild variant="secondary">
            <Link to="/dashboard">Back to dashboard</Link>
          </Button>
        }
      />
    </div>
  );
}
