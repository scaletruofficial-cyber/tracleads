import { Outlet, createFileRoute } from "@tanstack/react-router";

/**
 * Authentication shell — brand-led, deliberately separate from the workspace
 * chrome. Sprint 1 connects the real authentication flow to these screens.
 */
export const Route = createFileRoute("/auth")({
  component: AuthLayout,
});

function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              T
            </span>
            <span className="text-base font-semibold tracking-tight text-foreground">
              Tracleads
            </span>
          </div>
          <Outlet />
        </div>
      </div>

      <div className="relative hidden flex-col justify-between bg-primary-soft p-12 lg:flex">
        <p className="text-eyebrow text-primary-deep">Tracleads</p>
        <div className="max-w-md">
          <h2 className="text-display text-foreground">
            Track leads.
            <br />
            Automate sales.
            <br />
            Manage customers.
          </h2>
          <p className="mt-5 text-body text-muted-foreground">
            One calm workspace for everything that happens between a first enquiry and a
            long-term customer relationship.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">Built and owned by Scaletru.</p>
      </div>
    </div>
  );
}
