import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { TaskForm } from "@/components/tasks/task-form";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useInvalidateTasks } from "@/hooks/use-invalidate-tasks";
import { useWorkspace } from "@/contexts/workspace";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import {
  changedTaskFields,
  EMPTY_TASK,
  taskToFields,
  toTaskBody,
  type RelatedRef,
  type Task,
  type TaskFields,
} from "@/lib/tasks";

/** Create (no `task`) or edit (with `task`) in a side sheet. Pass `relation` to create a task for a record. */
export function TaskSheet({
  open,
  onOpenChange,
  task,
  relation,
  initialDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  relation?: RelatedRef;
  initialDate?: string;
}) {
  const { can, user } = useWorkspace();
  const invalidate = useInvalidateTasks();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const canAssign = can("leads.assign");
  const editing = Boolean(task);

  const initial: TaskFields = task
    ? taskToFields(task)
    : {
        ...EMPTY_TASK,
        assignedTo: user.id,
        ...(initialDate ? { dueDate: initialDate } : {}),
        ...(relation ? { relatedKind: relation.kind, relatedId: relation.id } : {}),
      };

  const mutation = useMutation({
    mutationFn: (values: TaskFields) => {
      if (!task)
        return api<Task>("/tasks", { method: "POST", body: toTaskBody(values, canAssign) });
      const diff = changedTaskFields(
        toTaskBody(taskToFields(task), canAssign),
        toTaskBody(values, canAssign),
      );
      return Object.keys(diff).length
        ? api<Task>(`/tasks/${task.id}`, { method: "PATCH", body: diff })
        : Promise.resolve(task);
    },
    onSuccess: async () => {
      await invalidate();
      toast.success(editing ? "Task updated" : "Task created");
      onOpenChange(false);
    },
    onError: (error) => {
      setServerErrors(fieldErrors(error));
      toast.error(errorMessage(error));
    },
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6">
          <SheetTitle>{editing ? "Edit task" : "Add task"}</SheetTitle>
          <SheetDescription>
            {editing
              ? "Update the details, due date or status."
              : "Only the title is required. Add a due date so it shows on your calendar."}
          </SheetDescription>
        </SheetHeader>
        {open ? (
          <TaskForm
            key={task?.id ?? "new"}
            initial={initial}
            submitting={mutation.isPending}
            submitLabel={editing ? "Save changes" : "Add task"}
            serverErrors={serverErrors}
            canAssign={canAssign}
            lockRelation={Boolean(relation)}
            showStatus={editing}
            onSubmit={(values) => mutation.mutate(values)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
