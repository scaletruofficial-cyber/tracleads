import { useQueryClient } from "@tanstack/react-query";

/** Refreshes everything a task change can touch. */
export function useInvalidateTasks() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ["tasks", "task", "record-tasks", "calendar", "activities", "dashboard"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}
