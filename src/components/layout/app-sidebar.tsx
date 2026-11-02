import { Link } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import { navigation } from "@/config/navigation";
import { useWorkspace } from "@/contexts/workspace";
import { cn } from "@/lib/utils";

type AppSidebarProps = {
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Called after navigating — used to close the mobile drawer. */
  onNavigate?: () => void;
  showCollapseToggle?: boolean;
};

export function AppSidebar({
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
  showCollapseToggle = true,
}: AppSidebarProps) {
  const { user, workspace, can, permissionsLoading } = useWorkspace();
  // UX only: the API still enforces every permission.
  const groups = navigation
    .map((group) => ({ ...group, items: group.items.filter((item) => permissionsLoading || can(item.permission)) }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center gap-2 border-b border-sidebar-border px-4",
          collapsed && "justify-center px-2",
        )}
      >
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            T
          </span>
          {!collapsed ? (
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              Tracleads
            </span>
          ) : null}
        </Link>
        {showCollapseToggle && !collapsed ? (
          <Button
            variant="tertiary"
            size="icon-sm"
            className="ml-auto"
            onClick={onToggleCollapsed}
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose />
          </Button>
        ) : null}
      </div>

      <div className={cn("px-3 py-3", collapsed && "px-2")}>
        {!collapsed ? (
          <div className="rounded-lg border border-sidebar-border px-3 py-2">
            <p className="truncate text-label text-foreground">{workspace.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.role}</p>
          </div>
        ) : null}
      </div>

      <nav className={cn("flex-1 overflow-y-auto px-3 pb-3", collapsed && "px-2")}>
        {groups.map((group) => (
          <div key={group.id} className="mb-5 last:mb-0">
            {!collapsed ? (
              <p className="px-2 pb-2 text-eyebrow text-muted-foreground">{group.label}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" aria-hidden />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      collapsed && "justify-center px-0",
                    )}
                    activeProps={{
                      className: "bg-sidebar-accent text-sidebar-accent-foreground",
                      "aria-current": "page",
                    }}
                  >
                    <item.icon className="size-[18px] shrink-0" strokeWidth={1.75} />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-sidebar-border p-3", collapsed && "px-2")}>
        {showCollapseToggle && collapsed ? (
          <Button
            variant="tertiary"
            size="icon-sm"
            className="mx-auto mb-2 flex"
            onClick={onToggleCollapsed}
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen />
          </Button>
        ) : null}
        <div className={cn("flex items-center gap-2.5", collapsed && "justify-center")}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-deep">
            {user.initials}
          </span>
          {!collapsed ? (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-label text-foreground">{user.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{user.role}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
