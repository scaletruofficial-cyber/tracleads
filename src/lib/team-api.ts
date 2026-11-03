import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import type { TeamMember } from "@/lib/leads";

/** Team list (managers and admins only). Other roles get an empty list and assign to themselves. */
export function useTeamMembers(enabled: boolean) {
  return useQuery({
    queryKey: ["team"],
    queryFn: () => api<TeamMember[]>("/team"),
    enabled,
    staleTime: 60_000,
  });
}

export function memberName(members: TeamMember[], id: string | null, meId: string): string {
  if (!id) return "Unassigned";
  if (id === meId) return "You";
  return members.find((m) => m.id === id)?.name ?? "Teammate";
}
