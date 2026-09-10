import { Outlet, createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { useState } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { navigation } from "@/config/navigation";
import { WorkspaceProvider } from "@/contexts/workspace";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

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

    const { data: workspaces } = await supabase.from("workspaces").select("id").limit(1);
    if (!workspaces?.length) {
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
          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </WorkspaceProvider>
  );
}
