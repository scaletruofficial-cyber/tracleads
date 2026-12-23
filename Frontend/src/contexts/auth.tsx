import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { api, clearTokens, hasTokens, onApiEvent, setTokens } from "@/lib/api";
import type { Role } from "@/lib/roles";

export type ApiUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  emailVerified: boolean;
};

export type ApiWorkspace = {
  id: string;
  name: string;
  subscriptionStatus?: string;
  trialEndsAt?: string | null;
  status?: string;
};

export type AuthSession = { user: ApiUser; workspace: ApiWorkspace; accessToken: string; refreshToken: string };

type AuthContextValue = {
  user: ApiUser | null;
  workspace: ApiWorkspace | null;
  loading: boolean;
  /** Set when the API could not be reached on startup. */
  offline: boolean;
  readOnly: boolean;
  suspended: boolean;
  signIn: (session: AuthSession) => void;
  signOut: () => Promise<{ error: Error | null }>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [workspace, setWorkspace] = useState<ApiWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  const refresh = useCallback(async () => {
    if (!hasTokens()) {
      setUser(null);
      setWorkspace(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api<{ user: ApiUser; workspace: ApiWorkspace }>("/auth/me");
      setUser(me.user);
      setWorkspace(me.workspace);
      setOffline(false);
      const sub = me.workspace?.subscriptionStatus;
      setReadOnly(sub === "expired" || sub === "canceled" || sub === "past_due");
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 0) setOffline(true);
      else if (status === 401) {
        setUser(null);
        setWorkspace(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return onApiEvent((event) => {
      if (event === "signed-out") {
        setUser(null);
        setWorkspace(null);
        queryClient.clear();
        void router.navigate({ to: "/auth/login", search: { reason: "expired" }, replace: true });
      }
      if (event === "subscription-required") setReadOnly(true);
      if (event === "workspace-suspended") setSuspended(true);
    });
  }, [refresh, queryClient, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      workspace,
      loading,
      offline,
      readOnly,
      suspended,
      refresh,
      signIn: (session) => {
        setTokens(session.accessToken, session.refreshToken);
        setUser(session.user);
        setWorkspace(session.workspace);
        setSuspended(false);
        setOffline(false);
        void queryClient.invalidateQueries();
      },
      signOut: async () => {
        try {
          await api("/auth/logout", { method: "POST" });
        } catch {
          /* sign out locally regardless */
        }
        clearTokens();
        setUser(null);
        setWorkspace(null);
        return { error: null };
      },
    }),
    [user, workspace, loading, offline, readOnly, suspended, refresh, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside an AuthProvider");
  return context;
}
