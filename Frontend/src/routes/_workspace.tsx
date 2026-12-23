import { Outlet, createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { useState } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CopyLink } from "@/components/app/copy-link";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { navigation } from "@/config/navigation";
import { WorkspaceProvider, useWorkspace } from "@/contexts/workspace";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/auth";
import { hasTokens } from "@/lib/api";
import { planLabel } from "@/lib/workspace-display";
import { useRealtime } from "@/lib/realtime";
import { api, errorMessage } from "@/lib/api";
import { toast } from "sonner";

/**
 * Business workspace shell: persistent sidebar + header + content.
 * Auth guards and workspace loading attach here in later sprints.
 */
export const Route = createFileRoute("/_workspace")({
  ssr: false,
  beforeLoad: () => {
    if (!hasTokens()) {
      throw redirect({ to: "/auth/login", search: { reason: "expired" } });
    }
  },
  component: WorkspaceLayout,
});

function useCurrentPageTitle() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname === "/notifications") return "Notifications";
  const match = navigation
    .flatMap((group) => group.items)
    .find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
  return match?.label ?? "Tracleads";
}

/** Opens the live connection once the workspace provider is mounted. */
function RealtimeConnection() {
  useRealtime();
  return null;
}

function WorkspaceLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const title = useCurrentPageTitle();

  return (
    <WorkspaceProvider>
      <RealtimeConnection />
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
          <AccountBanners />
          <main className="flex-1">
            <SuspendedGate />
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

function SuspendedGate() {
  const { suspended, signOut } = useAuth();
  if (!suspended) return <Outlet />;
  return (
    <div className="mx-auto max-w-md p-8 text-center">
      <h1 className="text-section-title text-foreground">This workspace is suspended</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Access to this workspace has been paused. Contact your workspace owner or Tracleads support.
      </p>
      <Button className="mt-6" variant="secondary" onClick={() => void signOut().then(() => (window.location.href = "/auth/login"))}>
        Sign out
      </Button>
    </div>
  );
}

/** Trial countdown, read-only upgrade notice and unverified-email reminder. */
function AccountBanners() {
  const { workspace, user, readOnly } = useWorkspace();
  const [sending, setSending] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  async function resend() {
    setSending(true);
    try {
      const res = await api<{ emailSent: boolean; verificationLink: string | null }>("/auth/resend-verification", { method: "POST" });
      if (res.verificationLink) {
        setLink(res.verificationLink);
        toast.success("Verification link ready. Copy it below.");
      } else {
        toast.success("Verification email sent. Check your inbox.");
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {readOnly ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-warning/30 bg-warning-soft px-4 py-2.5 text-sm text-foreground lg:px-6">
          <span className="flex-1">Your trial or subscription has ended. You can still view everything, but changes are paused until you upgrade.</span>
          <Button size="sm" asChild><a href="/pricing">Upgrade</a></Button>
        </div>
      ) : workspace.subscriptionStatus === "trialing" && workspace.trialEndsAt ? (
        <div className="border-b border-border bg-primary-soft px-4 py-2 text-sm text-primary-deep lg:px-6">
          {planLabel({ plan: "business", trialEndsAt: workspace.trialEndsAt })}
        </div>
      ) : null}
      {!user.emailVerified ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-2 text-sm text-foreground lg:px-6">
          <span className="flex-1">Please verify your email address ({user.email}).</span>
          <Button size="sm" variant="secondary" disabled={sending} onClick={() => void resend()}>
            {sending ? "Please wait…" : "Verify email"}
          </Button>
          {link ? (
            <div className="basis-full">
              <CopyLink link={link} label="Verification link" />
              <p className="mt-1 text-xs text-muted-foreground">Open this link in your browser to confirm your email address.</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
