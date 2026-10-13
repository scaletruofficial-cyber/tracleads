import { Outlet, createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { useState } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { navigation } from "@/config/navigation";
import { WorkspaceProvider, useWorkspace } from "@/contexts/workspace";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { getPendingInvite } from "@/lib/team";

/**
 * Business workspace shell: persistent sidebar + header + content.
 * Auth guards and workspace loading attach here in later sprints.
 */
export const Route = createFileRoute("/_workspace")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/auth/login", search: { reason: "expired" } });
    }

    const pendingInvite = getPendingInvite();
    if (pendingInvite) {
      throw redirect({ to: "/invite/$token", params: { token: pendingInvite } });
    }

    const { data: workspaces } = await supabase.from("workspaces").select("id").limit(1);
    if (!workspaces?.length) {
      const { data: memberships } = await supabase
        .from("workspace_members")
        .select("id")
        .eq("user_id", data.user.id)
        .eq("status", "inactive")
        .limit(1);
      if (memberships?.length) {
        throw redirect({ to: "/no-access" });
      }
      throw redirect({ to: "/auth/create-workspace" });
    }
  },
  component: WorkspaceLayout,
});

function useCurrentPageTitle() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const match = navigation
    .flatMap((group) => group.items)
    .find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
  return match?.label ?? "Tracleads";
}

function WorkspaceLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const title = useCurrentPageTitle();

  return (
    <WorkspaceProvider>
      <div className="flex min-h-screen bg-background">
        <aside
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 border-r border-sidebar-border transition-[width] duration-200 lg:block",
            collapsed ? "w-[72px]" : "w-64",
          )}
        >
          <AppSidebar collapsed={collapsed} onToggleCollapsed={() => setCollapsed((v) => !v)} />
        </aside>

        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <AppSidebar showCollapseToggle={false} onNavigate={() => setMobileNavOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader title={title} onOpenNav={() => setMobileNavOpen(true)} />
          <WorkspaceErrorBanner />
          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </WorkspaceProvider>
  );
}

/**
 * Surfaces workspace loading failures instead of silently showing an empty
 * workspace. Dismissible so a stale message never blocks the page.
 */
function WorkspaceErrorBanner() {
  const { error, refresh } = useWorkspace();
  const [dismissed, setDismissed] = useState(false);

  if (!error || dismissed) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 border-b border-warning/30 bg-warning-soft px-4 py-2.5 lg:px-6"
    >
      <p className="min-w-0 flex-1 text-sm text-foreground">{error}</p>
      <Button size="sm" variant="secondary" onClick={() => void refresh()}>
        Try again
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setDismissed(true)}>
        Dismiss
      </Button>
    </div>
  );
}
