import { invoke } from "@tauri-apps/api/core";
import type { Task, TaskInput, TaskStatus, TaskUpdate } from "../types/task";

export const taskCommands = {
  list: (status?: TaskStatus) =>
    invoke<Task[]>("get_tasks", { status }),
  create: ({ name, description }: TaskInput) =>
    invoke<Task>("create_task", { name, description }),
  update: (id: string, fields: TaskUpdate) =>
    invoke<Task>("update_task", {
      id,
      name: fields.name,
      description: fields.description,
      sortOrder: fields.sort_order,
    }),
  complete: (id: string) => invoke<Task>("complete_task", { id }),
  remove: (id: string) => invoke<void>("delete_task", { id }),
  reorder: (orderedIds: string[]) =>
    invoke<void>("reorder_tasks", { orderedIds }),
};
