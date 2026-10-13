import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/contexts/auth";
import { getInitials, roleLabel, type WorkspaceRole } from "@/lib/workspace-display";
import { supabase } from "@/integrations/supabase/client";

export type Workspace = {
  id: string;
  name: string;
  plan: string;
  initials: string;
  role: WorkspaceRole;
  trialEndsAt: string | null;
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
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  /** Permission keys granted by the backend for the current workspace. */
  permissions: Set<string>;
  permissionsLoading: boolean;
  can: (permission: string) => boolean;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const EMPTY_WORKSPACE: Workspace = {
  id: "empty-workspace",
  name: "Your workspace",
  plan: "business",
  initials: "TW",
  role: "viewer",
  trialEndsAt: null,
};

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user: authUser } = useAuth();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [profileName, setProfileName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!authUser) {
      setWorkspaces([]);
      setProfileName("");
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const [profileResult, workspaceResult, memberResult] = await Promise.all([
      supabase.from("profiles").select("full_name").eq("id", authUser.id).maybeSingle(),
      supabase
        .from("workspaces")
        .select("id, business_name, plan, owner_id, trial_ends_at")
        .order("created_at", { ascending: true }),
      supabase.from("workspace_members").select("workspace_id, role").eq("user_id", authUser.id),
    ]);

    if (workspaceResult.error) {
      setError("We couldn't load your workspaces. Check your connection and try again.");
    } else if (memberResult.error) {
      setError("We couldn't load your workspace roles. Check your connection and try again.");
    }

    const metadataName =
      typeof authUser.user_metadata?.["full_name"] === "string"
        ? String(authUser.user_metadata["full_name"]).trim()
        : "";
    const name = profileResult.data?.full_name?.trim() || metadataName || "Your account";

    if (profileResult.error) {
      setError("We couldn't load your profile name, so some names may look incomplete.");
    } else if (!profileResult.data) {
      const { error: upsertError } = await supabase
        .from("profiles")
        .upsert({ id: authUser.id, full_name: name });

      if (upsertError) {
        setError("We couldn't save your profile name. Your workspace still works as normal.");
      }
    }

    const roles = new Map(
      (memberResult.data ?? []).map((row) => [row.workspace_id, row.role as WorkspaceRole]),
    );

    const nextWorkspaces: Workspace[] = (workspaceResult.data ?? []).map((item) => ({
      id: item.id,
      name: item.business_name,
      plan: item.plan,
      initials: getInitials(item.business_name),
      role: roles.get(item.id) ?? (item.owner_id === authUser.id ? "owner" : "viewer"),
      trialEndsAt: item.trial_ends_at,
    }));

    setProfileName(name);
    setWorkspaces(nextWorkspaces);
    setWorkspaceId((current) =>
      current && nextWorkspaces.some((item) => item.id === current)
        ? current
        : nextWorkspaces[0]?.id ?? null,
    );
    setLoading(false);
  }, [authUser]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [permissionsLoading, setPermissionsLoading] = useState(true);

  useEffect(() => {
    if (!workspaceId) {
      setPermissions(new Set());
      setPermissionsLoading(loading);
      return;
    }
    let cancelled = false;
    setPermissionsLoading(true);
    void supabase.rpc("my_permissions", { _workspace_id: workspaceId }).then(({ data }) => {
      if (cancelled) return;
      setPermissions(new Set((data as string[] | null) ?? []));
      setPermissionsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, workspaces, loading]);

  const value = useMemo<WorkspaceContextValue>(() => {
    const workspace = workspaces.find((item) => item.id === workspaceId) ?? EMPTY_WORKSPACE;
    const metadataName = authUser?.user_metadata?.["full_name"];
    const name = profileName || (typeof metadataName === "string" ? metadataName : "Your account");

    return {
      workspace,
      workspaces,
      user: {
        id: authUser?.id ?? "",
        name,
        email: authUser?.email ?? "",
        role: workspace.id === EMPTY_WORKSPACE.id ? "No workspace yet" : roleLabel(workspace.role),
        initials: getInitials(name),
      },
      setWorkspaceId,
      loading,
      error,
      refresh,
      permissions,
      permissionsLoading,
      can: (permission: string) => permissions.has(permission),
    };
  }, [authUser, error, loading, profileName, refresh, workspaceId, workspaces, permissions, permissionsLoading]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside a WorkspaceProvider");
  }
  return context;
}
