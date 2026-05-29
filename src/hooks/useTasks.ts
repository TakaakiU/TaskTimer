import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { taskCommands } from "../lib/tauriCommands";
import type { Task, TaskInput, TaskStatus, TaskUpdate } from "../types/task";

const TASKS_KEY = ["tasks"] as const;

export function useTasks(status: TaskStatus = "active") {
  return useQuery<Task[]>({
    queryKey: [...TASKS_KEY, status],
    queryFn: () => taskCommands.list(status),
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskInput) => taskCommands.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...fields }: { id: string } & TaskUpdate) =>
      taskCommands.update(id, fields),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useCompleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => taskCommands.complete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useReactivateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => taskCommands.reactivate(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => taskCommands.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useReorderTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) => taskCommands.reorder(orderedIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}
