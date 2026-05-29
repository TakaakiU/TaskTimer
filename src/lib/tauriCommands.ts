import { invoke } from "@tauri-apps/api/core";
import type { Recovery, RecoveryAction } from "../types/snapshot";
import type { Summary } from "../types/summary";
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
  reactivate: (id: string) => invoke<Task>("reactivate_task", { id }),
  remove: (id: string) => invoke<void>("delete_task", { id }),
  reorder: (orderedIds: string[]) =>
    invoke<void>("reorder_tasks", { orderedIds }),
};

export const timerCommands = {
  listRunning: () => invoke<TimeEntry[]>("get_running_entries"),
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

export const snapshotCommands = {
  save: (entryId: string) => invoke<void>("save_snapshot", { entryId }),
  getRecoveries: () => invoke<Recovery[]>("get_recoveries"),
  resolve: (entryId: string, action: RecoveryAction) =>
    invoke<TimeEntry | null>("resolve_recovery", { entryId, action }),
};

export const summaryCommands = {
  get: (dateFrom: string, dateTo: string) =>
    invoke<Summary>("get_summary", { dateFrom, dateTo }),
};

export const settingsCommands = {
  getAll: () => invoke<Record<string, string>>("get_settings"),
  update: (key: string, value: string) =>
    invoke<void>("update_setting", { key, value }),
};
