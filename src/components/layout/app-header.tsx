import { Link, useNavigate } from "@tanstack/react-router";
import { Bell, LogOut, Menu, Settings, User } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { SearchInput } from "@/components/app/search-input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useWorkspace } from "@/contexts/workspace";
import { useAuth } from "@/contexts/auth";

type AppHeaderProps = {
  title: string;
  /** Contextual line under the title, e.g. a breadcrumb trail. */
  context?: string;
  onOpenNav: () => void;
};

export function AppHeader({ title, context, onOpenNav }: AppHeaderProps) {
  const { user, workspace } = useWorkspace();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut();
    await navigate({ to: "/auth/login", replace: true });
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card/95 px-4 backdrop-blur lg:px-6">
      <Button
        variant="tertiary"
        size="icon-sm"
        className="lg:hidden"
        onClick={onOpenNav}
        aria-label="Open navigation"
      >
        <Menu />
      </Button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-foreground">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{context ?? workspace.name}</p>
      </div>

      <SearchInput
        placeholder="Search Tracleads…"
        className="hidden w-64 md:block"
        aria-label="Search"
      />

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="tertiary" size="icon-sm" aria-label="Notifications">
            <Bell />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-0">
          <div className="border-b border-border px-4 py-3">
            <p className="text-label text-foreground">Notifications</p>
          </div>
          <div className="px-4 py-8 text-center">
            <p className="text-label text-foreground">You're all caught up</p>
            <p className="mt-1 text-sm text-muted-foreground">
              New leads, task reminders and deal updates will appear here.
            </p>
          </div>
        </PopoverContent>
      </Popover>

      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-deep transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Account menu"
        >
          {user.initials}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            <span className="block truncate text-label text-foreground">{user.name}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <User className="size-4" />
              Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings className="size-4" />
              Workspace settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void handleSignOut()}>
            <LogOut className="size-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
