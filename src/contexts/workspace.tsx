import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Workspace context foundation.
 *
 * Sprint 0 ships the shape and the UI behaviour only. A later sprint replaces
 * the seeded values with workspace data from the backend without changing the
 * consumer API below.
 */
export type Workspace = {
  id: string;
  name: string;
  plan: string;
  initials: string;
};

export type WorkspaceUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  initials: string;
};

type WorkspaceContextValue = {
  workspace: Workspace;
  workspaces: Workspace[];
  user: WorkspaceUser;
  setWorkspaceId: (id: string) => void;
};

const seededWorkspaces: Workspace[] = [
  { id: "cvc-real-estate", name: "CVC Real Estate", plan: "Business plan", initials: "CV" },
  { id: "scaletru", name: "Scaletru", plan: "Business plan", initials: "SC" },
];

const seededUser: WorkspaceUser = {
  id: "current-user",
  name: "David Okafor",
  email: "david@cvcrealestate.com",
  role: "Business Admin",
  initials: "DO",
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const defaultWorkspace = seededWorkspaces[0]!;
  const [workspaceId, setWorkspaceId] = useState(defaultWorkspace.id);

  const value = useMemo<WorkspaceContextValue>(() => {
    const workspace =
      seededWorkspaces.find((item) => item.id === workspaceId) ?? defaultWorkspace;
    return { workspace, workspaces: seededWorkspaces, user: seededUser, setWorkspaceId };
  }, [workspaceId, defaultWorkspace]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside a WorkspaceProvider");
  }
  return context;
}
