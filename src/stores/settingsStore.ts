import { create } from "zustand";
import { settingsCommands } from "../lib/tauriCommands";
import {
  DEFAULT_SETTINGS,
  type ConcurrencyMode,
  type LanguageSetting,
  type Settings,
  type SettingsKey,
} from "../types/settings";
import type { AggregationMode } from "../types/summary";

const BOOL_KEYS: SettingsKey[] = ["always_on_top", "confirm_on_stop"];
const NUMBER_KEYS: SettingsKey[] = [
  "snapshot_interval_sec",
  "window_width",
  "window_height",
];

function parseRaw(raw: Record<string, string>): Settings {
  const next: Settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(next) as SettingsKey[]) {
    const v = raw[key];
    if (v === undefined) continue;
    if (BOOL_KEYS.includes(key)) {
      (next as Record<SettingsKey, unknown>)[key] = v === "true";
    } else if (NUMBER_KEYS.includes(key)) {
      const parsed = parseInt(v, 10);
      if (Number.isFinite(parsed)) {
        (next as Record<SettingsKey, unknown>)[key] = parsed;
      }
    } else if (key === "concurrency_mode") {
      next.concurrency_mode = v === "single" ? "single" : "concurrent";
    } else if (key === "aggregation_mode") {
      const allowed: AggregationMode[] = [
        "raw_sum",
        "wall_clock_unique",
        "equal_split",
      ];
      next.aggregation_mode = (allowed as string[]).includes(v)
        ? (v as AggregationMode)
        : "raw_sum";
    } else if (key === "language") {
      next.language =
        v === "ja" || v === "en" || v === "auto"
          ? (v as LanguageSetting)
          : "auto";
    }
  }
  return next;
}

function serialize(key: SettingsKey, value: Settings[SettingsKey]): string {
  if (BOOL_KEYS.includes(key)) return value ? "true" : "false";
  if (NUMBER_KEYS.includes(key)) return String(value as number);
  return String(value);
}

type State = {
  settings: Settings;
  isLoaded: boolean;
};

type Actions = {
  load: () => Promise<void>;
  set: <K extends SettingsKey>(key: K, value: Settings[K]) => Promise<void>;
};

export const useSettingsStore = create<State & Actions>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  isLoaded: false,

  load: async () => {
    try {
      const raw = await settingsCommands.getAll();
      const parsed = parseRaw(raw);
      set({ settings: parsed, isLoaded: true });
    } catch (err) {
      console.error("settings load failed", err);
      set({ isLoaded: true });
    }
  },

  set: async (key, value) => {
    const previous = get().settings;
    const next: Settings = { ...previous, [key]: value };
    set({ settings: next });
    try {
      await settingsCommands.update(key, serialize(key, value));
    } catch (err) {
      console.error("settings update failed", key, err);
      set({ settings: previous });
    }
  },
}));

export type { ConcurrencyMode, LanguageSetting };
