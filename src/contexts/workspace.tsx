import { createContext, useContext, useMemo, type ReactNode } from "react";

import { useAuth } from "@/contexts/auth";
import { permissionsFor, roleLabel, type Role } from "@/lib/roles";
import { getInitials } from "@/lib/workspace-display";

export type Workspace = {
  id: string;
  name: string;
  plan: string;
  initials: string;
  role: Role | null;
  trialEndsAt: string | null;
  subscriptionStatus: string | null;
};

export type WorkspaceUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  initials: string;
  emailVerified: boolean;
};

type WorkspaceContextValue = {
  workspace: Workspace;
  user: WorkspaceUser;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  permissions: Set<string>;
  permissionsLoading: boolean;
  readOnly: boolean;
  /** Read permissions always pass; write permissions are off while read-only. */
  can: (permission: string) => boolean;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();

  const value = useMemo<WorkspaceContextValue>(() => {
    const role = auth.user?.role ?? null;
    const permissions = permissionsFor(role);
    const name = auth.user?.name || "Your account";
    const wsName = auth.workspace?.name || "Your workspace";
    return {
      workspace: {
        id: auth.workspace?.id ?? "empty-workspace",
        name: wsName,
        plan: "business",
        initials: getInitials(wsName),
        role,
        trialEndsAt: auth.workspace?.trialEndsAt ?? null,
        subscriptionStatus: auth.workspace?.subscriptionStatus ?? null,
      },
      user: {
        id: auth.user?.id ?? "",
        name,
        email: auth.user?.email ?? "",
        role: roleLabel(role),
        initials: getInitials(name),
        emailVerified: auth.user?.emailVerified ?? true,
      },
      loading: auth.loading,
      error: auth.offline ? "We can't reach the Tracleads server right now. Some data may be missing." : null,
      refresh: auth.refresh,
      permissions,
      permissionsLoading: auth.loading,
      readOnly: auth.readOnly,
      can: (p: string) => permissions.has(p) && (!auth.readOnly || p.endsWith(".view")),
    };
  }, [auth]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside a WorkspaceProvider");
  return context;
}
