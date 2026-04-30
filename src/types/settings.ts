import type { AggregationMode } from "./summary";

export type ConcurrencyMode = "single" | "concurrent";
export type LanguageSetting = "auto" | "ja" | "en";

export type Settings = {
  always_on_top: boolean;
  confirm_on_stop: boolean;
  snapshot_interval_sec: number;
  window_width: number;
  window_height: number;
  concurrency_mode: ConcurrencyMode;
  aggregation_mode: AggregationMode;
  language: LanguageSetting;
};

export const DEFAULT_SETTINGS: Settings = {
  always_on_top: false,
  confirm_on_stop: true,
  snapshot_interval_sec: 30,
  window_width: 380,
  window_height: 600,
  concurrency_mode: "concurrent",
  aggregation_mode: "raw_sum",
  language: "auto",
};

export type SettingsKey = keyof Settings;
