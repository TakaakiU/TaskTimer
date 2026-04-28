import { create } from "zustand";
import { timerCommands } from "../lib/tauriCommands";
import type { TimeEntry } from "../types/timeEntry";

type State = {
  runningEntry: TimeEntry | null;
  elapsedSeconds: number;
};

type Actions = {
  hydrate: () => Promise<void>;
  start: (taskId: string) => Promise<TimeEntry>;
  stop: (adjustmentSeconds: number) => Promise<TimeEntry | null>;
  recomputeElapsed: () => void;
  reset: () => void;
};

function elapsedFromStart(startedAtIso: string): number {
  const startMs = new Date(startedAtIso).getTime();
  if (Number.isNaN(startMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - startMs) / 1000));
}

export const useTimerStore = create<State & Actions>((set, get) => ({
  runningEntry: null,
  elapsedSeconds: 0,

  hydrate: async () => {
    const entry = await timerCommands.getRunning();
    if (entry) {
      set({
        runningEntry: entry,
        elapsedSeconds: elapsedFromStart(entry.started_at),
      });
    } else {
      set({ runningEntry: null, elapsedSeconds: 0 });
    }
  },

  start: async (taskId) => {
    const entry = await timerCommands.start(taskId);
    set({ runningEntry: entry, elapsedSeconds: 0 });
    return entry;
  },

  stop: async (adjustmentSeconds) => {
    const current = get().runningEntry;
    if (!current) return null;
    const updated = await timerCommands.stop(current.id, adjustmentSeconds);
    set({ runningEntry: null, elapsedSeconds: 0 });
    return updated;
  },

  recomputeElapsed: () => {
    const entry = get().runningEntry;
    if (!entry) return;
    set({ elapsedSeconds: elapsedFromStart(entry.started_at) });
  },

  reset: () => set({ runningEntry: null, elapsedSeconds: 0 }),
}));
