import { create } from "zustand";
import { timerCommands } from "../lib/tauriCommands";
import type { TimeEntry } from "../types/timeEntry";

type State = {
  runningEntries: TimeEntry[];
  elapsedByEntry: Record<string, number>;
};

type Actions = {
  hydrate: () => Promise<void>;
  start: (taskId: string) => Promise<TimeEntry>;
  stop: (entryId: string, adjustmentSeconds: number) => Promise<TimeEntry>;
  recomputeElapsed: () => void;
  reset: () => void;
};

function elapsedFromStart(startedAtIso: string): number {
  const startMs = new Date(startedAtIso).getTime();
  if (Number.isNaN(startMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - startMs) / 1000));
}

function computeElapsedMap(entries: TimeEntry[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const entry of entries) {
    map[entry.id] = elapsedFromStart(entry.started_at);
  }
  return map;
}

export const useTimerStore = create<State & Actions>((set, get) => ({
  runningEntries: [],
  elapsedByEntry: {},

  hydrate: async () => {
    const entries = await timerCommands.listRunning();
    set({
      runningEntries: entries,
      elapsedByEntry: computeElapsedMap(entries),
    });
  },

  start: async (taskId) => {
    const entry = await timerCommands.start(taskId);
    set((state) => {
      const exists = state.runningEntries.some((e) => e.id === entry.id);
      const next = exists
        ? state.runningEntries
        : [...state.runningEntries, entry];
      return {
        runningEntries: next,
        elapsedByEntry: {
          ...state.elapsedByEntry,
          [entry.id]: elapsedFromStart(entry.started_at),
        },
      };
    });
    return entry;
  },

  stop: async (entryId, adjustmentSeconds) => {
    const updated = await timerCommands.stop(entryId, adjustmentSeconds);
    set((state) => {
      const remaining = state.runningEntries.filter((e) => e.id !== entryId);
      const { [entryId]: _removed, ...restElapsed } = state.elapsedByEntry;
      return {
        runningEntries: remaining,
        elapsedByEntry: restElapsed,
      };
    });
    return updated;
  },

  recomputeElapsed: () => {
    const entries = get().runningEntries;
    if (entries.length === 0) return;
    set({ elapsedByEntry: computeElapsedMap(entries) });
  },

  reset: () => set({ runningEntries: [], elapsedByEntry: {} }),
}));

export function selectRunningEntryByTaskId(taskId: string) {
  return (state: State): TimeEntry | undefined =>
    state.runningEntries.find((e) => e.task_id === taskId);
}

export function selectElapsedForEntry(entryId: string | undefined) {
  return (state: State): number =>
    entryId ? (state.elapsedByEntry[entryId] ?? 0) : 0;
}
