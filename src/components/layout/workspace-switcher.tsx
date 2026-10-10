import { Check, ChevronsUpDown } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspace } from "@/contexts/workspace";
import { planLabel, roleLabel } from "@/lib/workspace-display";
import { cn } from "@/lib/utils";

/**
 * Workspace identity + switcher. The workspace list, the current user's role in
 * each workspace and the trial state all come from the workspace context.
 */
export function WorkspaceSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { workspace, workspaces, setWorkspaceId } = useWorkspace();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg border border-border bg-card p-2 text-left transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          collapsed && "justify-center px-0",
        )}
        aria-label={`Current workspace: ${workspace.name}`}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
          {workspace.initials}
        </span>
        {!collapsed ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-label text-foreground">{workspace.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {planLabel(workspace)}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="text-eyebrow text-muted-foreground">
          Workspaces
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workspaces.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => setWorkspaceId(item.id)}
            className="gap-2.5"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-primary-soft text-[11px] font-semibold text-primary-deep">
              {item.initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{item.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {roleLabel(item.role)}
              </span>
            </span>
            {item.id === workspace.id ? <Check className="size-4 text-primary" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
