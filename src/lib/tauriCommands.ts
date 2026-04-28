import { invoke } from "@tauri-apps/api/core";
import type { Task, TaskInput, TaskStatus, TaskUpdate } from "../types/task";
import type { TimeEntry } from "../types/timeEntry";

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

export const timerCommands = {
  getRunning: () => invoke<TimeEntry | null>("get_running_entry"),
  start: (taskId: string) => invoke<TimeEntry>("start_timer", { taskId }),
  stop: (entryId: string, adjustmentSeconds: number) =>
    invoke<TimeEntry>("stop_timer", { entryId, adjustmentSeconds }),
};

export const entryCommands = {
  list: (dateFrom: string, dateTo: string, taskId?: string) =>
    invoke<TimeEntry[]>("get_entries", { dateFrom, dateTo, taskId }),
  update: (
    id: string,
    fields: { duration_seconds?: number; note?: string },
  ) =>
    invoke<TimeEntry>("update_entry", {
      id,
      durationSeconds: fields.duration_seconds,
      note: fields.note,
    }),
  remove: (id: string) => invoke<void>("delete_entry", { id }),
};
