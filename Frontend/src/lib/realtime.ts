import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { io } from "socket.io-client";
import { toast } from "sonner";

import { useAuth } from "@/contexts/auth";
import { API_ORIGIN, getAccessToken, refreshAccessToken } from "@/lib/api";
import type { AppNotification } from "@/lib/notifications";

/**
 * One Socket.IO connection per signed-in session. The API is the source of truth: events only tell the UI
 * which cached data is stale, so screens refetch instead of patching their own state.
 */

const CRM_EVENT = /^(lead|contact|company|deal|task)\.(created|updated|deleted|synced)$/;

/** Query keys (prefixes) to refresh when each kind of record changes. */
const STALE_KEYS: Record<string, string[]> = {
  lead: ["leads", "lead"],
  contact: ["contacts", "contact", "company-contacts", "contact-deals"],
  company: ["companies", "company"],
  deal: ["deals", "deal", "company-deals", "contact-deals"],
  task: ["tasks", "record-tasks", "calendar"],
};

const EVENTS = [
  ...["lead", "contact", "company", "deal", "task"].flatMap((k) =>
    ["created", "updated", "deleted", "synced"].map((a) => `${k}.${a}`),
  ),
  "activity.created",
  "activity.updated",
  "activity.deleted",
  "notification.created",
  "notification.read",
];

export function useRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || typeof window === "undefined") return;

    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      timer = undefined;
      for (const key of pending) void queryClient.invalidateQueries({ queryKey: [key] });
      pending.clear();
    };
    const stale = (...keys: string[]) => {
      keys.forEach((k) => pending.add(k));
      timer ??= setTimeout(flush, 400); // one refetch for a burst of events
    };

    // The auth callback runs on every (re)connect, so a refreshed token is always used.
    const socket = io(API_ORIGIN, {
      auth: (cb) => cb({ token: getAccessToken() }),
      transports: ["websocket"],
      reconnectionDelayMax: 15_000,
    });

    socket.on("connect_error", (error) => {
      if (error.message === "UNAUTHENTICATED") void refreshAccessToken();
    });

    for (const event of EVENTS) {
      socket.on(event, (payload: unknown) => {
        if (event === "notification.created") {
          const { notification } = payload as { notification: AppNotification };
          toast(notification.message);
          stale("notifications");
          return;
        }
        if (event === "notification.read") return stale("notifications");
        if (event.startsWith("activity.")) return stale("activities", "dashboard");

        const kind = CRM_EVENT.exec(event)?.[1];
        if (kind) stale(...(STALE_KEYS[kind] ?? []), "activities", "dashboard");
      });
    }

    return () => {
      if (timer) clearTimeout(timer);
      socket.close();
    };
  }, [userId, queryClient]);
}
