import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, apiList } from "@/lib/api";
import {
  NOTIFICATIONS_PAGE_SIZE,
  type AppNotification,
  type NotificationCategory,
  type NotificationPrefs,
} from "@/lib/notifications";

/** Unread count across ALL notifications (computed by the API, not from the loaded page). */
export function useUnreadCount() {
  return useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => api<{ unread: number }>("/notifications/unread-count").then((r) => r.unread),
    refetchInterval: 120_000, // safety net if the live connection is down
  });
}

export function useRecentNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: () => apiList<AppNotification>("/notifications", { limit: 6 }),
    enabled,
  });
}

export function useNotificationFeed(unreadOnly: boolean) {
  return useInfiniteQuery({
    queryKey: ["notifications", "feed", unreadOnly],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      apiList<AppNotification>("/notifications", {
        page: pageParam,
        limit: NOTIFICATIONS_PAGE_SIZE,
        unread: unreadOnly ? "true" : undefined,
      }),
    getNextPageParam: (last) =>
      last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<AppNotification>(`/notifications/${id}/read`, { method: "POST" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ updated: number }>("/notifications/read-all", { method: "POST" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function useNotificationPrefs() {
  return useQuery({
    queryKey: ["notification-prefs"],
    queryFn: () => api<NotificationPrefs>("/notifications/preferences"),
  });
}

export function useUpdatePrefs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: Partial<Record<NotificationCategory, boolean>>) =>
      api<NotificationPrefs>("/notifications/preferences", { method: "PATCH", body: change }),
    onSuccess: (prefs) => queryClient.setQueryData(["notification-prefs"], prefs),
  });
}
