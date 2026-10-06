import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { useAuth } from "@/contexts/auth";
import { supabase } from "@/integrations/supabase/client";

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
  loading: boolean;
  refresh: () => Promise<void>;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user: authUser } = useAuth();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [profileName, setProfileName] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!authUser) {
      setWorkspaces([]);
      setProfileName("");
      setLoading(false);
      return;
    }

    setLoading(true);
    const [{ data: profile }, { data: workspaceRows }] = await Promise.all([
      supabase.from("profiles").select("full_name").eq("id", authUser.id).maybeSingle(),
      supabase
        .from("workspaces")
        .select("id, business_name, plan, owner_id")
        .order("created_at", { ascending: true }),
    ]);

    const metadataName = typeof authUser.user_metadata?.["full_name"] === "string"
      ? authUser.user_metadata["full_name"].trim()
      : "";
    const name = profile?.full_name?.trim() || metadataName || "Your account";

    if (!profile) {
      await supabase.from("profiles").upsert({ id: authUser.id, full_name: name });
    }

    const nextWorkspaces = (workspaceRows ?? []).map((item) => ({
      id: item.id,
      name: item.business_name,
      plan: item.plan === "business" ? "Business plan" : item.plan,
      initials: getInitials(item.business_name),
    }));

    setProfileName(name);
    setWorkspaces(nextWorkspaces);
    setWorkspaceId((current) =>
      current && nextWorkspaces.some((item) => item.id === current)
        ? current
        : nextWorkspaces[0]?.id ?? null,
    );
    setLoading(false);
  };

  useEffect(() => {
    void refresh();
  }, [authUser?.id]);

  const value = useMemo<WorkspaceContextValue>(() => {
    const workspace = workspaces.find((item) => item.id === workspaceId) ?? {
      id: "empty-workspace",
      name: "Your workspace",
      plan: "Business trial",
      initials: "TW",
    };
    const metadataName = authUser?.user_metadata?.["full_name"];
    const name = profileName || (typeof metadataName === "string" ? metadataName : "Your account");
    return {
      workspace,
      workspaces,
      user: {
        id: authUser?.id ?? "",
        name,
        email: authUser?.email ?? "",
        role: workspace.id === "empty-workspace" ? "Workspace owner" : "Workspace owner",
        initials: getInitials(name),
      },
      setWorkspaceId,
      loading,
      refresh,
    };
  }, [authUser, loading, profileName, refresh, workspaceId, workspaces]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

function getInitials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "TW";
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside a WorkspaceProvider");
  }
  return context;
}
