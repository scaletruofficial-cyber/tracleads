import { Building2, Handshake, LayoutDashboard, ListChecks, UserPlus } from "lucide-react";

/**
 * Static product visual built from the real Tracleads design system so the
 * public site never contradicts the actual workspace UI. Presentation only.
 */
const navPreview = [
  { label: "Dashboard", icon: LayoutDashboard, active: true },
  { label: "Leads", icon: UserPlus },
  { label: "Deals", icon: Handshake },
  { label: "Companies", icon: Building2 },
  { label: "Tasks", icon: ListChecks },
];

const pipeline = [
  { stage: "New", width: "w-full" },
  { stage: "Qualified", width: "w-4/5" },
  { stage: "Proposal", width: "w-3/5" },
  { stage: "Won", width: "w-2/5" },
];

export function ProductPreview() {
  return (
    <div
      role="img"
      aria-label="Preview of the Tracleads workspace showing the sidebar, lead metrics and sales pipeline"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-raised"
    >
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="ml-3 text-xs text-muted-foreground">Tracleads — Dashboard</span>
      </div>

      <div className="flex">
        <div className="hidden w-44 shrink-0 border-r border-border p-3 sm:block">
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-border p-2">
            <span className="flex size-6 items-center justify-center rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
              CV
            </span>
            <span className="truncate text-[11px] font-medium text-foreground">CVC Real Estate</span>
          </div>
          <div className="space-y-1">
            {navPreview.map((item) => (
              <div
                key={item.label}
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] ${
                  item.active
                    ? "bg-primary-soft font-medium text-primary-deep"
                    : "text-muted-foreground"
                }`}
              >
                <item.icon className="size-3.5" />
                {item.label}
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-4 bg-background p-4">
          <div className="grid grid-cols-3 gap-3">
            {["New leads", "Open deals", "Won this month"].map((label) => (
              <div key={label} className="rounded-xl border border-border bg-card p-3 shadow-soft">
                <p className="truncate text-[10px] text-muted-foreground">{label}</p>
                <p className="mt-1 h-5 w-10 rounded bg-primary-soft" />
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-card p-4 shadow-soft">
            <p className="text-[11px] font-medium text-foreground">Pipeline</p>
            <div className="mt-3 space-y-2.5">
              {pipeline.map((row) => (
                <div key={row.stage} className="flex items-center gap-3">
                  <span className="w-16 shrink-0 text-[10px] text-muted-foreground">
                    {row.stage}
                  </span>
                  <span className="h-2 flex-1 rounded-full bg-muted">
                    <span className={`block h-2 rounded-full bg-primary ${row.width}`} />
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-4 shadow-soft">
            <p className="text-[11px] font-medium text-foreground">Recent activity</p>
            <div className="mt-3 space-y-2.5">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-2.5">
                  <span className="size-6 shrink-0 rounded-full bg-success-soft" />
                  <span className="h-2 flex-1 rounded-full bg-muted" />
                  <span className="h-2 w-10 rounded-full bg-primary-soft" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
